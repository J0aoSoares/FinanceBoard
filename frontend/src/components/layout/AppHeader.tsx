import { AppShell, Group } from '@mantine/core';
import type { ReactNode } from 'react';
import { ColorSchemeToggle } from './ColorSchemeToggle';
import { BrandMark } from '../display/BrandMark';
import classes from './AppLayout.module.css';

interface AppHeaderProps {
  children?: ReactNode;
}

export function AppHeader({ children }: AppHeaderProps) {
  return (
    <AppShell.Header>
      <div className={classes.header}>
        <div className={classes.brand}>
          <BrandMark size={28} />
          FinanceBoard
        </div>
        <Group gap="md" wrap="nowrap">
          {children}
          <ColorSchemeToggle />
        </Group>
      </div>
    </AppShell.Header>
  );
}
