// Primary navigation, in reading order. Later milestones add Reels and Dossiers here.
export interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Home', end: true },
  { to: '/feed', label: 'Evidence feed' },
  { to: '/streak', label: 'Man Dan FC tracker' },
];