import type { Decorator, Preview } from '@storybook/react';
import '../src/tokens.css';
import '../src/components.css';

/** ar/en toolbar: sets lang and dir on the document, as the app does on the server. */
const withLocale: Decorator = (Story, ctx) => {
  const locale = (ctx.globals.locale as 'ar' | 'en') ?? 'ar';
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.lang = locale;
  document.documentElement.dir = dir;
  // Full-page stories (app shell) opt out of the padded, narrow story frame.
  const fullBleed = ctx.parameters.fullBleed === true;
  return (
    <div
      lang={locale}
      dir={dir}
      style={
        fullBleed
          ? undefined
          : { padding: '1.5rem', display: 'grid', gap: '1rem', maxInlineSize: '36rem' }
      }
    >
      <Story />
    </div>
  );
};

const preview: Preview = {
  globalTypes: {
    locale: {
      description: 'Language and direction',
      toolbar: {
        icon: 'globe',
        items: [
          { value: 'ar', title: 'العربية (RTL)' },
          { value: 'en', title: 'English (LTR)' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { locale: 'ar' },
  decorators: [withLocale],
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
};
export default preview;
