export interface NavItem {
  label: string;
  icon: string;
  path: string;
  exact?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}
