/** Why this device can't be somebody just now, in words. */
export function cantPlayLine(name: string, reason: 'busy' | 'gone'): string {
  return reason === 'busy' ? `${name} is already playing on another device.` : 'That player has been deleted.';
}
