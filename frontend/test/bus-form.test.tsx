import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SettingsProvider } from '../src/lib/settings';
import { BusForm } from '../src/pages/admin/BusForm';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
});
afterEach(cleanup);

async function submitWith(aliases: string) {
  const onSubmit = vi.fn(async () => {});
  render(<SettingsProvider><BusForm bus={null} routes={[]} onSubmit={onSubmit} onClose={() => {}} /></SettingsProvider>);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Name'), 'Test Bus');
  await user.click(screen.getByLabelText('Other names'));
  await user.paste(aliases);
  await user.click(screen.getByRole('button', { name: 'Register bus' }));
  return onSubmit;
}

it('explains the limits on other names instead of sending names the server refuses', async () => {
  for (const aliases of [Array.from({ length: 21 }, (_, index) => `n${index}`).join(','), 'x'.repeat(41)]) {
    const onSubmit = await submitWith(aliases);
    expect(screen.getByLabelText('Other names').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Use up to 20 names of 40 characters or fewer')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    cleanup();
  }
});

it('sends other names at the limit, trimmed and without blanks', async () => {
  const longest = 'x'.repeat(40);
  const names = [longest, ...Array.from({ length: 19 }, (_, index) => `n${index}`)];
  const onSubmit = await submitWith(` ${names.join(' , ')}, ,`);
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ id: 'test-bus', aliases: names }));
});
