from django_filters import FilterSet
from django_filters import CharFilter, NumberFilter, DateFilter, BooleanFilter, DateFromToRangeFilter, BaseInFilter
from django.db.models import Q, TextField
from django.db.models.functions import Cast
from django.core.exceptions import FieldDoesNotExist
from rest_framework.filters import OrderingFilter


def resolve_field(model, path):
    """`a__b__c` замыг model дээр шалгаж эцсийн талбарыг буцаана (олдохгүй бол None).
    Олон-олон / урвуу холбоосоор дамжвал мөр давхардах тул many=True-г тэмдэглэнэ."""
    field, many = None, False
    for part in path.split('__'):
        if model is None:
            return None, many
        try:
            field = model._meta.get_field(part)
        except FieldDoesNotExist:
            return None, many
        if field.many_to_many or field.one_to_many:
            many = True
        model = field.related_model if field.is_relation else None
    return field, many


def has_path(model, path):
    return resolve_field(model, path)[0] is not None


def queryset_has_path(queryset, path):
    """model-ийн талбар эсвэл queryset дээр annotate-лагдсан нэр мөн эсэх."""
    annotations = getattr(queryset.query, 'annotations', {}) or {}
    return path.split('__')[0] in annotations or has_path(queryset.model, path)


SENSITIVE = ('password', 'token', 'secret')


class GlobalOrderingFilter(OrderingFilter):
    """Хүснэгтийн баганаар эрэмбэлэх (nextgis.mn-тэй ижил).
    - ordering_fields-д байхгүй ч model дээр шууд (давхардалгүй) замтай баганыг зөвшөөрнө;
    - FK багана (user, org, type ...) id-аар биш нэрээр нь эрэмбэлэгдэнэ."""
    def readable(self, model, term):
        field, _ = resolve_field(model, term)
        if field is not None and (field.many_to_one or field.one_to_one) and field.related_model:
            rel = field.related_model
            for name in ('first_name', 'name', 'unit', 'label', 'title'):
                if has_path(rel, name):
                    return f'{term}__{name}'
        return term

    def remove_invalid_fields(self, queryset, fields, view, request):
        valid = {item[0] for item in self.get_valid_fields(queryset, view, {'request': request})}
        annotations = set(getattr(queryset.query, 'annotations', {}) or {})
        model = queryset.model
        result = []
        for term in fields:
            desc = term.startswith('-')
            name = term.lstrip('-')
            if not name or any(x in name.lower() for x in SENSITIVE):
                continue
            if name in annotations:
                result.append(term)
                continue
            field, many = resolve_field(model, name)
            if name in valid or (field is not None and not many and not field.many_to_many):
                if field is not None:
                    name = self.readable(model, name)
                elif name not in valid:
                    continue
                result.append(('-' if desc else '') + name)
        return result
class OrCharFilter(CharFilter):
    def __init__(self, *args, **kwargs):
        fields = kwargs.pop('field_name')
        if not isinstance(fields, (list, tuple)):
            fields = [fields]
        self.field_names = list(fields)
        kwargs['field_name'] = self.field_names[0]
        super().__init__(*args, **kwargs)

    def filter(self, qs, value):
        if not value:
            return qs
        lookup = self.lookup_expr or 'icontains'
        needs_cast = []
        for f in self.field_names:
            try:
                field = qs.model._meta.get_field(f)
                if field.get_internal_type() in {'IntegerField', 'BigIntegerField', 'PositiveIntegerField'}:
                    needs_cast.append(f)
            except FieldDoesNotExist:
                # Тухайн нэртэй талбар байхгүй бол тухайн field-ийг алгасана.
                continue
        for f in needs_cast:
            alias = f'__{f}_as_text'
            if alias not in qs.query.annotations:
                qs = qs.annotate(**{alias: Cast(f, TextField())})
        q = Q()
        for f in self.field_names:
            if not queryset_has_path(qs, f):
                continue
            alias = f'__{f}_as_text'
            if alias in qs.query.annotations:
                q |= Q(**{f'{alias}__{lookup}': value})
            else:
                q |= Q(**{f'{f}__{lookup}': value})
        return qs.filter(q)

class MultiFieldInFilter(BaseInFilter, CharFilter):
    def __init__(self, *args, **kwargs):
        fields = kwargs.pop('field_name')
        if not isinstance(fields, (list, tuple)):
            fields = [fields]
        self.field_names = list(fields)
        kwargs['field_name'] = self.field_names[0]
        super().__init__(*args, **kwargs)
    def _clean_values(self, value_list):
        vals = [str(v).strip() for v in (value_list or []) if str(v).strip() != ""]
        return vals
    def filter(self, qs, value):
        vals = self._clean_values(value)
        if not vals:
            return qs
        q = Q()
        for f in self.field_names:
            if not queryset_has_path(qs, f):
                continue
            if f.endswith('__id'):
                try:
                    id_vals = [int(v) for v in vals]
                except ValueError:
                    id_vals = vals
                q |= Q(**{f"{f}__in": id_vals})
            else:
                q |= Q(**{f"{f}__in": vals})
        return qs.filter(q).distinct()
    
class GlobalCharFilter(CharFilter):
    def __init__(self, *args, **kwargs):
        kwargs.setdefault('lookup_expr', 'icontains')
        super().__init__(*args, **kwargs)

class GlobalNumberFilter(NumberFilter):
    pass
class GlobalDateFilter(DateFilter):
    pass
class GlobalBooleanFilter(BooleanFilter):
    pass

class CommaSeparatedIntegerFilter(BaseInFilter, CharFilter):
    pass
class GlobalFilter(FilterSet):
    """Бүх хүснэгтэд нийтлэг шүүлтүүр. Model дээр байхгүй талбарын шүүлтүүрийг
    500 алдаа өгөхийн оронд алгасна (nextgis.mn-тэй ижил)."""
    def filter_queryset(self, queryset):
        for name, value in self.form.cleaned_data.items():
            f = self.filters[name]
            if (not f.method and f.field_name and not getattr(f, 'field_names', None)
                    and not queryset_has_path(queryset, f.field_name)):
                continue
            queryset = f.filter(queryset, value)
        return queryset

    def filter_user(self, queryset, name, value):
        if value in (None, ''):
            return queryset
        if str(value).strip().isdigit():
            return queryset.filter(user=int(value)) if has_path(queryset.model, 'user') else queryset
        q = Q()
        for f in ('first_name', 'last_name', 'register'):
            if has_path(queryset.model, f'user__{f}'):
                q |= Q(**{f'user__{f}__icontains': value})
        return queryset.filter(q) if q else queryset

        # Profile Fields
    # Хэрэглэгч: тоо бол FK id-аар, текст бол овог, нэр, регистрээр (nextgis.mn-тэй ижил)
    user = CharFilter(method='filter_user')
    user_id = GlobalNumberFilter(field_name='user')  # бүртгэсэн хэрэглэгчийн FK id-аар шүүх

    user__first_name = OrCharFilter(
        field_name=('user__first_name', 'user__last_name', 'user__register'),
        lookup_expr='icontains',
    )
    name_or_register =  OrCharFilter(
        field_name=('user__first_name', 'user__register'),
        lookup_expr='icontains',
    )
    measurement__measured_date = GlobalDateFilter(field_name='measurement__measured_date')
    measurement__point__name = OrCharFilter( 
        field_name=('measurement__point__name', 'measurement__point__number'),
        lookup_expr='icontains',)
    measurement__point=GlobalNumberFilter(field_name='measurement__point__id')
    unit__in = CommaSeparatedIntegerFilter(field_name='unit')
    email = GlobalCharFilter(field_name='user__email')
    register = GlobalCharFilter()
    is_new = GlobalBooleanFilter(field_name='is_new')
    is_citizen = GlobalBooleanFilter(field_name='is_citizen')
    register = GlobalCharFilter(field_name='user__register')
    group = GlobalNumberFilter(field_name='group')  # filter by group ID
    geomtype = GlobalNumberFilter(field_name='geomtype')  # filter by group ID
    order=GlobalNumberFilter(field_name='order') 
    parent=GlobalNumberFilter(field_name='parent')
    uniqid = GlobalCharFilter()
    level__parent__parent=GlobalNumberFilter(field_name='level__parent__parent')
    level__parent=GlobalNumberFilter(field_name='level__parent')
    level=GlobalNumberFilter(field_name='level')
    level__parent__parent__name=GlobalCharFilter(field_name='level__parent__parent__name')
    level__parent__name=GlobalCharFilter(field_name='level__parent__name')
    level__name=GlobalCharFilter(field_name='level__name')
    parent__parent__unit=GlobalNumberFilter(field_name='parent__parent__unit')
    parent__unit=GlobalNumberFilter(field_name='parent__unit')
    unit=GlobalNumberFilter(field_name='unit')
    location__unit__parent__parent=GlobalNumberFilter(field_name='location__unit__parent__parent')
    location__unit__parent=GlobalNumberFilter(field_name='location__unit__parent')
    docType=GlobalNumberFilter(field_name='docType')
    parent=GlobalNumberFilter(field_name='parent')
    path = GlobalCharFilter()
    minscale = GlobalNumberFilter()
    maxscale = GlobalNumberFilter()
    code = GlobalCharFilter()
    description = GlobalCharFilter()
    is_real=GlobalBooleanFilter()
    role = GlobalNumberFilter(field_name='role__id')
    name = GlobalCharFilter(field_name='name')
    number = GlobalCharFilter(field_name='number')
    name_or_number =  OrCharFilter(
        field_name=('name', 'number'),
        lookup_expr='icontains',
    )
    network_in = MultiFieldInFilter(
        field_name=('network__parent__id', 'children__network__parent__id','parent__network__parent__id'),
        lookup_expr='in',
    )
    status_code=GlobalCharFilter(field_name='status_code', lookup_expr='startswith')
    roles_in = CommaSeparatedIntegerFilter(field_name='roles__id', lookup_expr='in')
    unit_in = CommaSeparatedIntegerFilter(field_name='unit__id', lookup_expr='in')
    names_in = GlobalCharFilter(field_name='names__name')
    name_id_in = CommaSeparatedIntegerFilter(field_name='names__id', lookup_expr='in')
    class_in = CommaSeparatedIntegerFilter(field_name='network__id', lookup_expr='in')
    nomek_in = CommaSeparatedIntegerFilter(field_name='nomek__id', lookup_expr='in')
    system_in = CommaSeparatedIntegerFilter(field_name='system__id', lookup_expr='in')
    status_in = CommaSeparatedIntegerFilter(field_name='status__id', lookup_expr='in')
    point_nomek_in=CommaSeparatedIntegerFilter(field_name='point__nomek__id', lookup_expr='in')
    point_unit_query=GlobalCharFilter(field_name='point__unit__id',lookup_expr='icontains')
    point_unit_in = CommaSeparatedIntegerFilter(field_name='point__unit__id', lookup_expr='in')
    installed=GlobalDateFilter(field_name='installed')
    count=GlobalNumberFilter(field_name='count')
    nomek100=GlobalCharFilter(field_name='nomek100')
    point_id=GlobalNumberFilter(field_name='point')

    measurement_system_in = CommaSeparatedIntegerFilter(field_name='measurements__system__id', lookup_expr='in')
    measurement_network_in = CommaSeparatedIntegerFilter(field_name='measurements__network__parent__id', lookup_expr='in')
    measurement_class_in= CommaSeparatedIntegerFilter(field_name='measurements__network__id', lookup_expr='in')
    point_name_or_number =  OrCharFilter(
        field_name=('point__name', 'point__number'),
        lookup_expr='icontains',
    )
    measurement_point_name_or_number =  OrCharFilter(
        field_name=('measurement__point__name', 'measurement__point__number'),
        lookup_expr='icontains',
    )
    store=GlobalNumberFilter(field_name='store')
    table__name=GlobalCharFilter(field_name='table__name')
    store__name=GlobalCharFilter(field_name='store__name')
    column_name=GlobalCharFilter(field_name='column_name')
    column=GlobalCharFilter(field_name='column')
    geomtype=GlobalCharFilter(field_name='geomtype')


    key=GlobalCharFilter()
    layer=GlobalNumberFilter(field_name='layer')
    is_list=GlobalBooleanFilter()
    attribute = GlobalNumberFilter(field_name='attribute')
    menu = GlobalNumberFilter(field_name='menu')
    job = GlobalNumberFilter(field_name='job')
    status = GlobalNumberFilter(field_name='status')
    itrf = GlobalNumberFilter(field_name='itrf')
    year = GlobalNumberFilter(field_name='year')
    doy = GlobalNumberFilter(field_name='doy')

    point__name=GlobalCharFilter(field_name='point__name')
    point__number=GlobalCharFilter(field_name='point__number')
    project=GlobalNumberFilter(field_name='project__id')
    project__name=GlobalCharFilter(field_name='project__name')

    status_code=GlobalNumberFilter(field_name='status_code')
    method=GlobalCharFilter(field_name='method')
    remote_ip=GlobalCharFilter(field_name='remote_ip')
    url=GlobalCharFilter(field_name='url')
    datetime=GlobalDateFilter(field_name='datetime')


    # Нэрээр хайхад овог, нэр, регистрээр (model-д байхгүй замыг алгасна)
    first_name = OrCharFilter(
        field_name=('first_name', 'last_name', 'register'),
        lookup_expr='icontains',
    )
    last_name = GlobalCharFilter()
    email = GlobalCharFilter()
    code = GlobalCharFilter()
    is_active = BooleanFilter()
    
    measured_start_date = DateFilter(field_name='measurements__measured_date', lookup_expr='gte')
    measured_end_date = DateFilter(field_name='measurements__measured_date', lookup_expr='lte')

    created_date = DateFilter(field_name='created_date', lookup_expr='gte')
    end_date = DateFilter(field_name='created_date', lookup_expr='lte')
    
    modified_date = DateFromToRangeFilter()
    joined_date = DateFromToRangeFilter()
    date_joined = DateFromToRangeFilter()
    start_date = DateFromToRangeFilter()
    madeyear=DateFromToRangeFilter()
    start_date = GlobalDateFilter()


    serial= GlobalCharFilter()
    website = GlobalCharFilter()
    phone = GlobalCharFilter()
    mobile = GlobalCharFilter()

    # Monpos & Points
    marker_num = GlobalCharFilter()
    name = GlobalCharFilter()
    point_doy= GlobalCharFilter(field_name='job__doy')
    point_year= GlobalCharFilter(field_name='job__year')
    job = GlobalCharFilter(field_name='job__id')
    is_static = GlobalBooleanFilter()
    geodeticnetwork_name = GlobalCharFilter(field_name='geodeticnetwork__name')
    itrf_name=GlobalCharFilter(field_name='itrf__name')
    status_name=GlobalCharFilter(field_name='status__name')
    location_unit1 = GlobalCharFilter(field_name='location__unit1')
    location_unit2 = GlobalCharFilter(field_name='location__unit2')
    items__point__in = CommaSeparatedIntegerFilter(field_name='items__point__id', lookup_expr='in')
