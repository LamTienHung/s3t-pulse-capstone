// Primary navigation, in reading order. Dossiers are added later in M2.
export interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Home', end: true },
  { to: '/feed', label: 'Evidence feed' },
  { to: '/reels', label: 'Reels' },
  { to: '/streak', label: 'Man Dan FC tracker' },
];