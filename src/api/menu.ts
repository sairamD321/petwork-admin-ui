import { shareInFlight } from './cache';
import { apiRequest } from './client';

/** A main-menu or sub-menu entry used by the sidebar. */
export interface MenuItem {
  id: string;
  label: string;
  /** Icon name sent by the backend (main menus only). */
  icon?: string | null;
  /** Route/URL the item opens. */
  path?: string | null;
  /** Sub-menu entries. */
  children?: MenuItem[];
  /** Blueprint describing the data table this item opens (columns, data API, actions). */
  dataTableBlueprintUrl?: string | null;
  /** Blueprint describing the search form for that table. */
  searchBlueprintUrl?: string | null;
  /** `true` for the Dashboard menu: a single link (no sub-menu) that opens the dashboard screen. */
  isDashboard?: boolean;
}

const DASHBOARD_MENU = /dashboard|home/i;

/**
 * The Dashboard main menu is one link, never a sub-menu: clicking it opens the dashboard straight away.
 * Its blueprint comes from the first sub-menu that has one (the backend sends the dashboard as a
 * sub-menu, e.g. "Store Dashboard" for store staff, "Admin Dashboard" for admins).
 */
function asDashboard(item: MenuItem): MenuItem {
  const children = item.children ?? [];
  const source = children.find((c) => c.dataTableBlueprintUrl) ?? children[0];
  return {
    ...item,
    children: [],
    isDashboard: true,
    path: source?.path ?? item.path,
    dataTableBlueprintUrl: source?.dataTableBlueprintUrl ?? item.dataTableBlueprintUrl,
    searchBlueprintUrl: source?.searchBlueprintUrl ?? item.searchBlueprintUrl,
  };
}

// --- Backend DTOs (GET /users/api/menulinks) ---

interface SubMenuDto {
  subMenuCode: string;
  subMenuName: string;
  url?: string | null;
  order?: number | null;
  dataTableBluePrintUrl?: string | null;
  searchBluePrintUrl?: string | null;
}

interface MainMenuDto {
  mainMenuCode: string;
  mainMenuName: string;
  icon?: string | null;
  subMenuList?: SubMenuDto[];
}

interface MenuResponseDto {
  records?: MainMenuDto[];
  errorMessages?: string[] | null;
}

const loadMenuShared = shareInFlight(() => loadMenu());

/** The main menu and sub-menus the signed-in admin may see. Fetched fresh on every call (not cached). */
export const fetchMenu = (): Promise<MenuItem[]> => loadMenuShared('menu');

async function loadMenu(): Promise<MenuItem[]> {
  const res = await apiRequest<MenuResponseDto>('/users/api/menulinks');

  if (res?.errorMessages?.length && !res.records?.length) {
    throw new Error(res.errorMessages.join('. '));
  }

  const items: MenuItem[] = (res?.records ?? []).map((main) => ({
    id: main.mainMenuCode,
    label: main.mainMenuName,
    icon: main.icon,
    children: [...(main.subMenuList ?? [])]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((sub) => ({
        id: sub.subMenuCode,
        label: sub.subMenuName,
        path: sub.url,
        dataTableBlueprintUrl: sub.dataTableBluePrintUrl,
        searchBlueprintUrl: sub.searchBluePrintUrl,
      })),
  }));
  return items.map((item) => (DASHBOARD_MENU.test(`${item.id} ${item.label}`) ? asDashboard(item) : item));
}
