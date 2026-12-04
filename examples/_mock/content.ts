/**
 * The content of the mock site the read-tool examples query: a home page, a folder of recipes and a folder of
 * articles, answered for the four queries the read tools send (ExponentialNode, ExponentialChildren,
 * ExponentialSearch, ExponentialAiContentClasses), with the variables and cache tags a real site would use.
 */
import { mockSite, type MockSite } from './site.js';

export interface DemoNode {
  id: number;
  remoteId: string;
  name: string;
  classIdentifier: string;
  className: string;
  published: string;
  modified: string;
  url: string;
  urlAlias: string;
  language: string;
  location: { id: number; parentId: number };
  intro?: { text: string };
}

function node(id: number, parentId: number, name: string, classIdentifier: string, urlAlias: string, published: string, intro?: string): DemoNode {
  return {
    id: id + 200,
    remoteId: `demo-${id}`,
    name,
    classIdentifier,
    className: classIdentifier === 'folder' ? 'Folder' : classIdentifier === 'ng_recipe' ? 'Recipe' : 'Article',
    published,
    modified: published,
    url: `/${urlAlias}`,
    urlAlias,
    language: 'eng-GB',
    location: { id, parentId },
    ...(intro ? { intro: { text: intro } } : {}),
  };
}

/** The nodes of the demo tree, by node id. */
export const demoNodes: DemoNode[] = [
  node(2, 1, 'Fit & Healthy', 'folder', '', '2026-01-01T09:00:00+00:00'),
  node(60, 2, 'Recipes', 'folder', 'recipes', '2026-01-02T09:00:00+00:00'),
  node(61, 2, 'Articles', 'folder', 'articles', '2026-01-02T09:00:00+00:00'),
  node(70, 60, 'Pasta with spinach', 'ng_recipe', 'recipes/pasta-with-spinach', '2026-03-10T12:00:00+00:00', 'Twenty minutes, one pan.'),
  node(71, 60, 'Green lentil soup', 'ng_recipe', 'recipes/green-lentil-soup', '2026-04-02T12:00:00+00:00', 'Warm and filling.'),
  node(72, 60, 'Pasta salad', 'ng_recipe', 'recipes/pasta-salad', '2026-05-20T12:00:00+00:00', 'For a summer day.'),
  node(80, 61, 'Ten minutes of mobility', 'ng_article', 'articles/ten-minutes-of-mobility', '2026-02-14T08:00:00+00:00', 'Start the day moving.'),
];

const sorters: Record<string, (a: DemoNode, b: DemoNode) => number> = {
  PRIORITY: (a, b) => a.location.id - b.location.id,
  PUBLISHED: (a, b) => a.published.localeCompare(b.published),
  MODIFIED: (a, b) => a.modified.localeCompare(b.modified),
  NAME: (a, b) => a.name.localeCompare(b.name),
};

function below(parentId: number, depth: number): DemoNode[] {
  const direct = demoNodes.filter((n) => n.location.parentId === parentId);
  return depth <= 1 ? direct : [...direct, ...direct.flatMap((n) => below(n.location.id, depth - 1))];
}

/** Keeps only what was asked for: `intro` only when the selection names it. */
function shape(n: DemoNode, query: string | undefined): DemoNode {
  if (query?.includes('intro')) return n;
  const rest: DemoNode = { ...n };
  delete rest.intro;
  return rest;
}

/**
 * A mock site with the demo content. `signedIn: false` refuses contentClasses as an anonymous key would
 * (INTROSPECTION_DISABLED).
 */
export function contentSite(options: { signedIn?: boolean } = {}): MockSite {
  return mockSite({
    operations: {
      ExponentialNode: (req) => {
        const v = req.variables ?? {};
        const found = demoNodes.find(
          (n) => n.location.id === v['nodeId'] || (v['nodeUrlAlias'] !== undefined && n.urlAlias === String(v['nodeUrlAlias']).replace(/^\//, '')) || n.remoteId === v['nodeRemoteId'],
        );
        return { data: { node: found ? shape(found, req.query) : null }, cacheTags: found ? ['ez-all', `c${found.id}`, `l${found.location.id}`] : ['ez-all'] };
      },
      ExponentialChildren: (req) => {
        const v = req.variables ?? {};
        const classes = v['listClasses'] as string[] | undefined;
        let all = below(Number(v['listParentId']), Number(v['listDepth'] ?? 1)).filter((n) => !classes || classes.includes(n.classIdentifier));
        all = [...all].sort(sorters[String(v['listSortField'] ?? 'PRIORITY')]);
        if (v['listSortOrder'] === 'DESC') all.reverse();
        const offset = Number(v['listOffset'] ?? 0);
        const page = all.slice(offset, offset + Number(v['listLimit'] ?? 25));
        return {
          data: { children: { totalCount: all.length, pageInfo: { hasNextPage: offset + page.length < all.length, endCursor: null }, nodes: page.map((n) => shape(n, req.query)) } },
          cacheTags: ['ez-all', `pl${String(v['listParentId'])}`],
        };
      },
      ExponentialSearch: (req) => {
        const v = req.variables ?? {};
        const words = String(v['searchText']).toLowerCase().split(/\s+/).filter(Boolean);
        const classes = v['searchClasses'] as string[] | undefined;
        const subtree = v['searchSubtree'] as number[] | undefined;
        const after = v['searchPublishedAfter'] as string | undefined;
        const hits = demoNodes.filter(
          (n) =>
            words.every((w) => `${n.name} ${n.intro?.text ?? ''}`.toLowerCase().includes(w)) &&
            (!classes || classes.includes(n.classIdentifier)) &&
            (!subtree || subtree.includes(n.location.parentId)) &&
            (!after || n.published >= after),
        );
        const offset = Number(v['searchOffset'] ?? 0);
        const page = hits.slice(offset, offset + Number(v['searchLimit'] ?? 25));
        return { data: { search: { totalCount: hits.length, engine: 'mock', pageInfo: { hasNextPage: false, endCursor: null }, nodes: page.map((n) => shape(n, req.query)) } }, cacheTags: ['ez-all', 'dq'] };
      },
      ExponentialAiContentClasses: (req) => {
        if (options.signedIn === false) {
          return { data: null, errors: [{ message: 'The schema may only be read by signed-in requests.', extensions: { code: 'INTROSPECTION_DISABLED' } }] };
        }
        const all = [
          { identifier: 'folder', name: 'Folder', description: '', container: true, fields: [{ identifier: 'name', name: 'Name', datatype: 'ezstring', required: true, translatable: true }] },
          {
            identifier: 'ng_recipe',
            name: 'Recipe',
            description: 'A recipe with its ingredients',
            container: false,
            fields: [
              { identifier: 'title', name: 'Title', datatype: 'ezstring', required: true, translatable: true },
              { identifier: 'intro', name: 'Intro', datatype: 'ezxmltext', required: false, translatable: true },
            ],
          },
        ];
        const ids = req.variables?.['identifiers'] as string[] | undefined;
        return { data: { contentClasses: ids ? all.filter((c) => ids.includes(c.identifier)) : all } };
      },
    },
  });
}
