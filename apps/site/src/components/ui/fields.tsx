'use client';

import type { Key } from 'react';
import {
  SearchField as AriaSearchField,
  Select as AriaSelect,
  Button,
  Input,
  ListBox,
  ListBoxItem,
  Popover,
  SelectValue,
  ToggleButton,
} from 'react-aria-components';
import styles from './ui.module.css';

export function SearchField({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <AriaSearchField
      value={value}
      onChange={onChange}
      aria-label={label}
      className={styles.searchField}
    >
      <Input className={styles.searchInput} placeholder={placeholder} />
    </AriaSearchField>
  );
}

export interface SelectOption {
  id: string;
  label: string;
}

export function Select({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: SelectOption[];
  label: string;
}) {
  return (
    <AriaSelect
      selectedKey={value}
      onSelectionChange={(k: Key | null) => onChange(String(k ?? options[0]?.id ?? ''))}
      aria-label={label}
      className={styles.select}
    >
      <Button className={styles.selectButton}>
        <SelectValue />
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 4l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </Button>
      <Popover className={styles.popover}>
        <ListBox className={styles.listBox}>
          {options.map((o) => (
            <ListBoxItem key={o.id} id={o.id} className={styles.option}>
              {o.label}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}

export function Chip({
  selected,
  onChange,
  children,
}: {
  selected: boolean;
  onChange: (selected: boolean) => void;
  children: string;
}) {
  return (
    <ToggleButton isSelected={selected} onChange={onChange} className={styles.chip}>
      {children}
    </ToggleButton>
  );
}
