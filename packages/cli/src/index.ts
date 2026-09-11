/**
 * Library entry point for @aymanx/judgekappa. Everything from the core and
 * report packages is re-exported so one install covers CLI and programmatic use.
 */
export * from '@judgekappa/core';
export * from '@judgekappa/report';
export { renderTerminal, widestLine, wrapText } from './terminal.js';
export type { TerminalOptions } from './terminal.js';
