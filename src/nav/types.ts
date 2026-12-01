// The shapes the shared navigation (bays, spec drawer, site menu, breadcrumbs)
// is built from. A Section plugs into all of them by exporting a `Section`.

/** A link in a drawer list or the site menu. */
export interface NavItem {
  title: string;
  href: string;
  /** Shown as a status tag in the drawer list, e.g. "active", "refuted". */
  status?: string;
  /** Nested items in the site menu (a Track's Areas, say). Ignored by the drawer. */
  children?: NavItem[];
}

/** One step of a breadcrumb trail. The last step is the current page and needs no href. */
export interface Crumb {
  title: string;
  href?: string;
}

export interface Section {
  /** Stable id, used for the bay and drawer, e.g. "projects". */
  key: string;
  /** The Section's name as Visitors see it, e.g. "Projects". */
  title: string;
  /** The Section index page, e.g. "/projects/". */
  href: string;
  /** One or two sentences, shown in the drawer and as the index page lead. */
  summary: string;
  bay: {
    /** e.g. "BAY // BUILDS" */
    tag: string;
    desc: string;
    /** Optional address pill shown after the description. */
    pill?: string;
    /** Footer text; given the Section's items so it can count them. */
    footer: string | ((items: NavItem[]) => string);
  };
  /** The Section's items: the drawer lists them, and so does the site menu unless `menuItems` is set. */
  items?: () => Promise<NavItem[]>;
  /** What the site menu lists under the Section, when it differs from `items` (Learning: Tracks with Areas, then Courses). */
  menuItems?: () => Promise<NavItem[]>;
}
