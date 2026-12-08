import { PaginationBar } from '../common/PaginationBar';

interface UserTablePaginationProps {
  page: number;
  size: number;
  total: number;
  itemCount: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

export function UserTablePagination(props: UserTablePaginationProps) {
  return <PaginationBar {...props} itemLabel="users" className="px-6 py-4 border-t border-gray-200" />;
}
