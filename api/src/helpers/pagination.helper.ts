export interface Pagination {
  size?: number;
  page?: number;
  rows: Array<object>;
  totalCount: number;
  totalPages: number;
  currentPage: number;
}

/** The most rows one request may ask for, whatever calls this. */
export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 10;

export const getPagination = ({
  page,
  size,
}: {
  page?: number;
  size?: number;
}) => {
  const take = Math.min(size ? +size : DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const skip = page ? page * take : 0;

  return { take, skip };
};

export const getPagingData = ({
  data,
  size = 10,
  page = 0,
}: {
  data: any;
  size?: number;
  page?: number;
}) => {
  return {
    rows: data && data[0],
    totalCount: data && data[1],
    totalPages: Math.ceil(data && Number(data[1]) / Math.min(Number(size), MAX_PAGE_SIZE)),
    currentPage: Number(page) + 1,
  };
};

/** Text to look for with LIKE, in which `%` and `_` stand for themselves. */
export const escapeLike = (text: string): string => text.replace(/[\\%_]/g, '\\$&');
