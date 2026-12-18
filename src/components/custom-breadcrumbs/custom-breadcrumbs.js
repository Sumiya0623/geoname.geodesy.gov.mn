import PropTypes from 'prop-types';

import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';

import { usePathname } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import LinkItem from './link-item';

// ----------------------------------------------------------------------

//: Цэсний бүлэг биш, ерөнхий эхлэл -- гарчигт харуулахгүй.
const ROOT_NAMES = ['Дашбоард', 'Dashboard'];
//: Гарчиг дээр хулгана ойртоход -- холбоос гэдгийг анзаарагдахуйц цэнхэр.
const LINK_COLOR = '#1877F2';

// Нэг мөр: **Хэсэг** (холбоос) • одоогийн хуудас.  Хэсэг = эхний утгатай
// breadcrumb (``Дашбоард`` г.м. ерөнхий эхлэлийг алгасна), дарахад тухайн
// хэсгийн хуудас руу (href, эс бөгөөс одоогийн хуудас).  Breadcrumb үлдэхгүй
// бол ``heading``-ийг гарчиг болгоно.
export default function CustomBreadcrumbs({
  links = [],
  action,
  heading,
  moreLink,
  activeLast,
  sx,
  ...other
}) {
  const pathname = usePathname();

  const steps = links.filter((link) => link?.name && !ROOT_NAMES.includes(link.name));
  const section = steps.length >= 2 || (steps.length === 1 && !heading) ? steps[0] : null;
  const rest = section
    ? steps.slice(1)
    : steps.filter((link) => link.name !== heading);
  const title = section ? section.name : heading;
  // Хуудсуудын href ихэвчлэн хуулбар (``paths.dashboard.root`` г.м.) -- зөвхөн
  // одоогийн хуудасны эцэг зам байвал (``/x/role/new`` -> ``/x/role``) ашиглана,
  // эс бөгөөс одоогийн хуудас руугаа.
  const trim = (value) => String(value || '').split('?')[0].replace(/\/+$/, '');
  const parent = trim(section?.href);
  const titleHref =
    parent && parent.split('/').length > 2 && trim(pathname).startsWith(`${parent}/`)
      ? section.href
      : pathname;
  const lastName = rest.length ? rest[rest.length - 1].name : null;

  return (
    // Нягт нэг мөр: гарчиг + breadcrumb хажуу хажуудаа; утсан дээр үйлдэл доор нь.
    // Доод зай бүх хуудсанд ижил (MONPOS-ийн жишиг) -- хуудас бүр өөр mb өгдөг байсан.
    <Box sx={{ ...sx, mb: 2 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        alignItems={{ xs: 'stretch', sm: 'center' }}
        spacing={{ xs: 1.5, sm: 2 }}
      >
        <Stack
          direction="row"
          alignItems="center"
          flexWrap="wrap"
          columnGap={1.5}
          rowGap={0.5}
          sx={{ flexGrow: 1, minWidth: 0 }}
        >
          {/* HEADING -- хэсгийн холбоос */}
          {title && (
            <Link
              component={RouterLink}
              href={titleHref}
              underline="none"
              color="text.primary"
              sx={{
                display: 'inline-flex',
                '&:hover': {
                  color: LINK_COLOR,
                  '& .bc-title': { textDecoration: 'underline', textUnderlineOffset: 4 },
                },
              }}
            >
              <Typography variant="h5" component="span" className="bc-title" sx={{ color: 'inherit' }}>
                {title}
              </Typography>
            </Link>
          )}

          {/* BREADCRUMBS -- одоогийн хуудас */}
          {title && !!rest.length && <Separator />}
          {!!rest.length && (
            <Breadcrumbs separator={<Separator />} {...other}>
              {rest.map((link) => (
                <LinkItem
                  key={link.name || ''}
                  link={link}
                  activeLast={activeLast}
                  disabled={link.name === lastName}
                />
              ))}
            </Breadcrumbs>
          )}
        </Stack>

        {action && <Box sx={{ flexShrink: 0 }}> {action} </Box>}
      </Stack>

      {/* MORE LINK */}
      {!!moreLink && (
        <Box sx={{ mt: 2 }}>
          {moreLink.map((href) => (
            <Link
              key={href}
              href={href}
              variant="body2"
              target="_blank"
              rel="noopener"
              sx={{ display: 'table' }}
            >
              {href}
            </Link>
          ))}
        </Box>
      )}
    </Box>
  );
}

CustomBreadcrumbs.propTypes = {
  sx: PropTypes.object,
  action: PropTypes.node,
  links: PropTypes.array,
  heading: PropTypes.oneOfType([PropTypes.string, PropTypes.node]),
  moreLink: PropTypes.array,
  activeLast: PropTypes.bool,
};

// ----------------------------------------------------------------------

function Separator() {
  return (
    <Box
      component="span"
      sx={{
        width: 4,
        height: 4,
        borderRadius: '50%',
        bgcolor: 'text.disabled',
      }}
    />
  );
}
