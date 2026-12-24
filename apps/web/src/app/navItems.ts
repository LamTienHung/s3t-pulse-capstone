// Primary navigation, in reading order
export interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Home', end: true },
  { to: '/feed', label: 'Evidence feed' },
  { to: '/reels', label: 'Reels' },
  { to: '/dossiers', label: 'Dossiers' },
  { to: '/streak', label: 'Man Dan FC tracker' },
];