import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Button,
  Checkbox,
  Collapse,
  Drawer,
  Input,
  Menu,
  Modal,
  Paper,
  Popover,
  Tooltip,
  createTheme,
  defaultVariantColorsResolver,
  type MantineColorsTuple,
  type VariantColorsResolver,
} from '@mantine/core';
import classes from './components.module.css';

const scale = (name: string): MantineColorsTuple =>
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(
    (shade) => `var(--fb-${name}-${shade})`,
  ) as unknown as MantineColorsTuple;

const PRIMARY_COLORS = new Set([undefined, 'brand', 'blue']);

const variantColorResolver: VariantColorsResolver = (input) => {
  const colors = defaultVariantColorsResolver(input);
  if (input.variant === 'filled' && PRIMARY_COLORS.has(input.color)) {
    return {
      ...colors,
      color: 'var(--fb-accent-contrast)',
      hoverColor: 'var(--fb-accent-contrast)',
    };
  }
  return colors;
};

const transitionProps = { transition: 'fade', duration: 150 } as const;

export const theme = createTheme({
  primaryColor: 'brand',
  primaryShade: { light: 6, dark: 6 },
  autoContrast: false,
  defaultRadius: 'sm',
  activeClassName: '',
  cursorType: 'pointer',
  variantColorResolver,

  colors: {
    brand: scale('brand'),
    blue: scale('brand'),
    gray: scale('gray'),
    dark: scale('dark'),
    green: scale('green'),
    red: scale('red'),
    amber: scale('amber'),
    yellow: scale('amber'),
  },

  white: 'var(--fb-white)',
  black: 'var(--fb-black)',

  fontFamily: 'var(--fb-font-sans)',
  fontFamilyMonospace: 'var(--fb-font-sans)',
  headings: {
    fontFamily: 'var(--fb-font-sans)',
    fontWeight: 'var(--fb-weight-bold)',
    sizes: {
      h1: { fontSize: 'var(--fb-font-size-xxl)', lineHeight: '1.25' },
      h2: { fontSize: 'var(--fb-font-size-xl)', lineHeight: '1.25' },
      h3: { fontSize: 'var(--fb-font-size-lg)', lineHeight: '1.3' },
      h4: { fontSize: 'var(--fb-font-size-md)', lineHeight: '1.35' },
      h5: { fontSize: 'var(--fb-font-size-md)', lineHeight: '1.35' },
      h6: { fontSize: 'var(--fb-font-size-sm)', lineHeight: '1.35' },
    },
  },

  fontSizes: {
    xs: 'var(--fb-font-size-xs)',
    sm: 'var(--fb-font-size-sm)',
    md: 'var(--fb-font-size-md)',
    lg: 'var(--fb-font-size-lg)',
    xl: 'var(--fb-font-size-xl)',
  },

  lineHeights: {
    xs: 'var(--fb-line-height-normal)',
    sm: 'var(--fb-line-height-normal)',
    md: 'var(--fb-line-height-normal)',
    lg: 'var(--fb-line-height-normal)',
    xl: 'var(--fb-line-height-tight)',
  },

  spacing: {
    xs: 'var(--fb-space-xs)',
    sm: 'var(--fb-space-sm)',
    md: 'var(--fb-space-md)',
    lg: 'var(--fb-space-lg)',
    xl: 'var(--fb-space-xl)',
  },

  radius: {
    xs: 'var(--fb-radius-xs)',
    sm: 'var(--fb-radius-sm)',
    md: 'var(--fb-radius-md)',
    lg: 'var(--fb-radius-lg)',
    xl: 'var(--fb-radius-xl)',
  },

  shadows: {
    xs: 'none',
    sm: 'none',
    md: 'none',
    lg: 'none',
    xl: 'none',
  },

  components: {
    Button: Button.extend({ classNames: { root: classes.button } }),
    ActionIcon: ActionIcon.extend({
      classNames: { root: classes.actionIcon },
    }),
    Anchor: Anchor.extend({ defaultProps: { underline: 'always' } }),
    Checkbox: Checkbox.extend({
      defaultProps: { iconColor: 'var(--fb-accent-contrast)' },
    }),
    Badge: Badge.extend({
      defaultProps: { radius: 'xs' },
      classNames: { root: classes.badge },
    }),
    Alert: Alert.extend({ classNames: { title: classes.alertTitle } }),
    Paper: Paper.extend({ defaultProps: { shadow: 'none' } }),
    Input: Input.extend({ classNames: { input: classes.input } }),
    Modal: Modal.extend({
      defaultProps: {
        radius: 'lg',
        shadow: 'none',
        transitionProps,
        overlayProps: { color: 'var(--fb-overlay)', backgroundOpacity: 1 },
      },
      classNames: {
        content: classes.modalContent,
        header: classes.modalHeader,
        title: classes.modalTitle,
      },
    }),
    Drawer: Drawer.extend({
      defaultProps: {
        shadow: 'none',
        transitionProps,
        overlayProps: { color: 'var(--fb-overlay)', backgroundOpacity: 1 },
      },
    }),
    Menu: Menu.extend({
      defaultProps: { radius: 'sm', transitionProps },
      classNames: { dropdown: classes.dropdown, item: classes.menuItem },
    }),
    Popover: Popover.extend({
      defaultProps: { radius: 'sm', transitionProps },
      classNames: { dropdown: classes.dropdown },
    }),
    Tooltip: Tooltip.extend({
      defaultProps: { radius: 'sm', transitionProps },
      classNames: { tooltip: classes.tooltip },
    }),
    Collapse: Collapse.extend({ defaultProps: { transitionDuration: 150 } }),
  },
});
