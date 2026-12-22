// ----------------------------------------------------------------------

// Хайлт/шүүлтийн мөрийн input элементүүд
const INPUTS = '.MuiTextField-root, .MuiFormControl-root, .MuiAutocomplete-root';

export function cssBaseline(theme) {
  return {
    MuiCssBaseline: {
      styleOverrides: {
        '*': {
          boxSizing: 'border-box',
        },
        html: {
          margin: 0,
          padding: 0,
          width: '100%',
          height: '100%',
          WebkitOverflowScrolling: 'touch',
        },
        body: {
          margin: 0,
          padding: 0,
          width: '100%',
          height: '100%',
        },
        // Утсан дээрх хайлт/шүүлтийн мөр (toolbar): сүүлийн input болон түүний
        // ард байгаа reset/нэмэх зэрэг товчнууд НЭГ мөрөнд; бусад input бүтэн
        // мөр эзэлнэ (товч тусдаа мөр эзэлж том зай үүсгэхгүй). Хадгалах товчтой
        // формд нөлөөлөхгүй — зөвхөн icon товчоор төгссөн мөрөнд.
        '@media (max-width: 899.95px)': {
          // (:has() дотор :has() бичиж болохгүй — тиймээс тусдаа хэсгүүдээр)
          [[
            `.MuiStack-root:has(> ${INPUTS})`,
            ':is(:has(> .MuiIconButton-root:last-child), :has(> :last-child .MuiIconButton-root))',
            ':not(:has(> :last-child .MuiButton-root, > :last-child .MuiInputBase-root))',
          ].join('')]:
            {
              flexDirection: 'row !important',
              flexWrap: 'wrap',
              alignItems: 'center !important',
              gap: '12px 4px',
              '& > *': {
                margin: '0 !important',
                flex: '0 0 auto',
                minWidth: 0,
              },
              [`& > :is(${INPUTS})`]: {
                flex: '1 1 100%',
              },
              // Сүүлийн input — ардах товчнуудтайгаа нэг мөрөнд
              [`& > :is(${INPUTS}):not(:has(~ :is(${INPUTS})))`]: {
                flex: '1 1 0',
              },
            },
        },
        '#root, #__next': {
          width: '100%',
          height: '100%',
        },
        input: {
          '&[type=number]': {
            MozAppearance: 'textfield',
            '&::-webkit-outer-spin-button': {
              margin: 0,
              WebkitAppearance: 'none',
            },
            '&::-webkit-inner-spin-button': {
              margin: 0,
              WebkitAppearance: 'none',
            },
          },
        },
        img: {
          maxWidth: '100%',
          display: 'inline-block',
          verticalAlign: 'bottom',
        },
      },
    },
  };
}
