export interface ParsedQueryOptions {
  page: number;
  limit: number;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  search?: string;
  filters: Record<string, string>;
}

export function parsePaginationQuery(query: Record<string, any>): ParsedQueryOptions {
  const page = Math.max(parseInt(query.page || '1', 10), 1);
  const rawLimit = parseInt(query.limit || '20', 10);
  const limit = Math.min(Math.max(rawLimit, 1), 100); // Max page size constraint = 100
  const sortBy = query.sortBy || 'createdAt';
  const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';
  const search = query.search ? String(query.search).trim() : undefined;

  const filters: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (key.startsWith('filter[') && key.endsWith(']')) {
      const field = key.substring(7, key.length - 1);
      filters[field] = String(value);
    }
  }

  return {
    page,
    limit,
    sortBy,
    sortOrder,
    search,
    filters,
  };
}

export function paginateArray<T>(
  items: T[],
  options: ParsedQueryOptions,
  searchFilterFn?: (item: T, search: string) => boolean
): { paginatedItems: T[]; total: number } {
  let filtered = items;

  // Apply search
  if (options.search && searchFilterFn) {
    filtered = filtered.filter((item) => searchFilterFn(item, options.search!));
  }

  // Apply generic filters
  for (const [key, val] of Object.entries(options.filters)) {
    filtered = filtered.filter((item: any) => {
      if (item[key] === undefined) return true;
      return String(item[key]).toLowerCase() === val.toLowerCase();
    });
  }

  const total = filtered.length;
  const startIndex = (options.page - 1) * options.limit;
  const paginatedItems = filtered.slice(startIndex, startIndex + options.limit);

  return { paginatedItems, total };
}
