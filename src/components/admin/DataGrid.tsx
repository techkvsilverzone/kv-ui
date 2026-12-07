import { useMemo, useRef, useState, type ReactNode } from 'react';
import { AgGridReact } from 'ag-grid-react';
import {
  AllCommunityModule,
  ModuleRegistry,
  themeQuartz,
  type ColDef,
  type GetRowIdParams,
  type RowClickedEvent,
  type SelectionChangedEvent,
} from 'ag-grid-community';
import { Download, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

ModuleRegistry.registerModules([AllCommunityModule]);

/** AG Grid in the app's own colours (Shadcn CSS variables), so grids follow the admin theme and dark mode. */
const gridTheme = themeQuartz.withParams({
  fontFamily: 'inherit',
  fontSize: 13,
  backgroundColor: 'hsl(var(--card))',
  foregroundColor: 'hsl(var(--foreground))',
  headerBackgroundColor: 'hsl(var(--muted))',
  headerTextColor: 'hsl(var(--muted-foreground))',
  borderColor: 'hsl(var(--border))',
  accentColor: 'hsl(var(--primary))',
  rowHoverColor: 'hsl(var(--muted) / 0.6)',
  selectedRowBackgroundColor: 'hsl(var(--primary) / 0.08)',
  wrapperBorderRadius: 8,
  headerFontWeight: 600,
});

export type GridColumn<T> = ColDef<T>;

interface DataGridProps<T> {
  rows: T[];
  columns: ColDef<T>[];
  getRowId: (row: T) => string;
  loading?: boolean;
  /** Placeholder of the search box that filters every column. */
  searchPlaceholder?: string;
  /** Buttons shown to the right of the search box (e.g. "Add product"). */
  toolbar?: ReactNode;
  /** CSV file name for the Export button; omit to hide it. */
  exportName?: string;
  emptyText?: string;
  onRowClick?: (row: T) => void;
  /** Tick boxes on each row; the current selection is reported here. */
  onSelectionChange?: (rows: T[]) => void;
  pageSize?: number;
}

/** The one grid every admin list uses: search, sorting, column filters, paging (10 by default) and CSV export. */
export function DataGrid<T>({
  rows,
  columns,
  getRowId,
  loading,
  searchPlaceholder = 'Search…',
  toolbar,
  exportName,
  emptyText = 'Nothing to show yet.',
  onRowClick,
  onSelectionChange,
  pageSize = 10,
}: DataGridProps<T>) {
  const gridRef = useRef<AgGridReact<T>>(null);
  const [search, setSearch] = useState('');

  const defaultColDef = useMemo<ColDef<T>>(
    () => ({ sortable: true, filter: true, resizable: true, flex: 1, minWidth: 110 }),
    [],
  );

  const exportCsv = () => {
    const keys = columns
      .map((c) => c.colId ?? (c.field as string | undefined))
      .filter((k): k is string => !!k && k !== 'actions');
    gridRef.current?.api.exportDataAsCsv({ fileName: `${exportName}.csv`, columnKeys: keys });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-9 pl-8"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {exportName && (
            <Button variant="outline" size="sm" className="gap-1.5" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="h-3.5 w-3.5" />
              Export
            </Button>
          )}
          {toolbar}
        </div>
      </div>
      <AgGridReact<T>
        ref={gridRef}
        theme={gridTheme}
        rowData={rows}
        columnDefs={columns}
        defaultColDef={defaultColDef}
        getRowId={(p: GetRowIdParams<T>) => getRowId(p.data)}
        loading={loading}
        quickFilterText={search}
        pagination
        paginationPageSize={pageSize}
        paginationPageSizeSelector={[10, 20, 50, 100]}
        domLayout="autoHeight"
        overlayNoRowsTemplate={`<span class="text-sm">${emptyText}</span>`}
        rowSelection={onSelectionChange ? { mode: 'multiRow', checkboxes: true, headerCheckbox: true, enableClickSelection: false } : undefined}
        onSelectionChanged={onSelectionChange ? (e: SelectionChangedEvent<T>) => onSelectionChange(e.api.getSelectedRows()) : undefined}
        onRowClicked={
          onRowClick
            ? (e: RowClickedEvent<T>) => {
                // Clicks on buttons/links inside a cell act on their own, not as a row click.
                if ((e.event?.target as HTMLElement | null)?.closest('button, a, input, [role="checkbox"]')) return;
                if (e.data) onRowClick(e.data);
              }
            : undefined
        }
        rowClass={onRowClick ? 'cursor-pointer' : undefined}
      />
    </div>
  );
}

/** Formatters shared by grid columns. */
export const inr = (n: unknown) =>
  typeof n === 'number' && Number.isFinite(n)
    ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n)
    : '—';
export const shortDate = (v: unknown) =>
  v ? new Date(String(v)).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
