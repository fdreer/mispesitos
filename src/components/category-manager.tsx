"use client"

import { useCallback, useMemo, useOptimistic, useState, useTransition } from "react"
import { toast } from "sonner"
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronRight,
  FolderInput,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
} from "lucide-react"

import { CategoryDialog, type CategoryDialogMode } from "@/components/category-dialog"
import { Segmented } from "@/components/segmented"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { hueColor, hueTint } from "@/lib/category-color"
import { CategoryIcon, categoryIcon } from "@/lib/category-icons"
import { buildCategoryTree, categoryLabels, normalizeSearch } from "@/lib/category-tree"
import { playSound } from "@/lib/click-sound"
import { cn, pluralize } from "@/lib/utils"
import { archiveCategory, unarchiveCategory } from "@/server/actions/categories"
import type { Category } from "@/server/queries"

type Kind = "income" | "expense"

const EMPTY_ARCHIVED_OVERRIDES: Record<string, boolean> = {}

/** El icono de la categoría sobre su color: lo que identifica cada fila. */
function CategoryTile({
  icon,
  name,
  hue,
  small = false,
  muted = false,
}: {
  icon: string | null
  name: string
  hue: number
  small?: boolean
  muted?: boolean
}) {
  const hasIcon = categoryIcon(icon) !== null
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center",
        small ? "size-7 rounded-lg" : "size-9 rounded-xl",
        muted && "opacity-50 grayscale",
      )}
      style={{ backgroundColor: hueTint(hue), color: hueColor(hue) }}
    >
      {hasIcon ? (
        <CategoryIcon icon={icon} className={small ? "size-3.5" : "size-4"} />
      ) : (
        <span className={cn("font-semibold", small ? "text-[11px]" : "text-xs")}>
          {(name.trim()[0] ?? "?").toUpperCase()}
        </span>
      )}
    </span>
  )
}

export function CategoryManager({
  categories,
  movementCounts = {},
  defaultKind = "expense",
}: {
  /** Las de los dos tipos: la pestaña elige cuáles se ven. */
  categories: Category[]
  movementCounts?: Record<string, number>
  defaultKind?: Kind
}) {
  const [kind, setKind] = useState<Kind>(defaultKind)
  const [query, setQuery] = useState("")
  const [, startTransition] = useTransition()
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set())
  const [optimisticArchived, setOptimisticArchived] = useOptimistic<
    Record<string, boolean>,
    Record<string, boolean>
  >(EMPTY_ARCHIVED_OVERRIDES, (state, updates) => ({ ...state, ...updates }))
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null)
  const [dialog, setDialog] = useState<CategoryDialogMode | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [showArchived, setShowArchived] = useState(false)
  const closeDialog = useCallback(() => setDialog(null), [])

  const effectiveCategories = useMemo(() => {
    if (Object.keys(optimisticArchived).length === 0) return categories
    return categories.map((c) =>
      c.id in optimisticArchived ? { ...c, archived: optimisticArchived[c.id] } : c,
    )
  }, [categories, optimisticArchived])

  const ofKind = useMemo(
    () => effectiveCategories.filter((c) => c.kind === kind),
    [effectiveCategories, kind],
  )
  const labels = useMemo(() => categoryLabels(ofKind), [ofKind])
  const tree = useMemo(() => buildCategoryTree(ofKind.filter((c) => !c.archived)), [ofKind])
  const archivadas = useMemo(() => ofKind.filter((c) => c.archived), [ofKind])

  const q = normalizeSearch(query)
  const searching = q !== ""
  const visibleTree = useMemo(() => {
    if (!q) return tree
    const matches = (name: string) => normalizeSearch(name).includes(q)
    return tree
      .map((node) => {
        // Si coincide el padre se ven todas sus hijas; si no, sólo las que coinciden.
        if (matches(node.name)) return node
        const children = node.children.filter((c) => matches(c.name))
        return children.length > 0 ? { ...node, children } : null
      })
      .filter((n) => n !== null)
  }, [tree, q])

  function handleArchivedToggle(id: string, archived: boolean) {
    setRowError(null)
    const target = ofKind.find((c) => c.id === id)
    const updates: Record<string, boolean> = { [id]: !archived }
    if (!archived) {
      for (const c of ofKind) {
        if (c.parentId === id) updates[c.id] = true
      }
    } else if (target?.parentId) {
      updates[target.parentId] = false
    }
    setPendingIds((prev) => new Set(prev).add(id))
    startTransition(async () => {
      setOptimisticArchived(updates)
      const result = archived ? await unarchiveCategory(id) : await archiveCategory(id)
      setPendingIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      if (!result.ok) {
        setRowError({ id, message: result.message })
      } else {
        playSound(archived ? "success" : "cancel")
        toast.success(archived ? "Categoría desarchivada" : "Categoría archivada")
      }
    })
  }

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function rowMenu(category: Category, depth: 0 | 1, childCount: number) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={pendingIds.has(category.id)}
              aria-label={`Acciones de ${category.name}`}
              className="text-muted-foreground"
            />
          }
        >
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {depth === 0 && (
            <DropdownMenuItem onClick={() => setDialog({ type: "create", parent: category })}>
              <Plus />
              Agregar subcategoría
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setDialog({ type: "edit", category })}>
            <Pencil />
            Editar
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDialog({ type: "move", category })}>
            <FolderInput />
            Mover a…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => handleArchivedToggle(category.id, false)}>
            <Archive />
            {childCount > 0 ? "Archivar con sus subcategorías" : "Archivar"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  function errorFor(id: string) {
    return rowError?.id === id ? (
      <p className="text-destructive pb-2 pl-12 text-xs">{rowError.message}</p>
    ) : null
  }

  return (
    <div className="space-y-4">
      {/* Barra: tipo, búsqueda y el alta. Un solo lugar para crear. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Segmented
          label="Tipo de categoría"
          value={kind}
          onChange={(next) => {
            setKind(next)
            setShowArchived(false)
          }}
          className="sm:w-56 sm:shrink-0"
          options={[
            { value: "expense", label: "Egresos" },
            { value: "income", label: "Ingresos" },
          ]}
        />
        <div className="relative flex-1">
          <Search
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar categoría"
            aria-label="Buscar categoría"
            className="h-9 pl-9"
          />
        </div>
        <Button sound type="button" onClick={() => setDialog({ type: "create" })}>
          <Plus />
          Nueva categoría
        </Button>
      </div>

      <ul
        className="divide-y divide-foreground/[0.05] overflow-hidden rounded-xl bg-foreground/[0.02]"
        aria-label={kind === "income" ? "Categorías de ingresos" : "Categorías de egresos"}
      >
        {visibleTree.map((node) => {
          const label = labels.get(node.id)!
          const childCount = node.children.length
          const isOpen = searching || expanded.has(node.id)
          const total =
            (movementCounts[node.id] ?? 0) +
            node.children.reduce((n, c) => n + (movementCounts[c.id] ?? 0), 0)
          const childrenId = `subcategorias-${node.id}`
          return (
            <li key={node.id}>
              <div className="flex items-center gap-3 py-2.5 pr-2 pl-3.5">
                <CategoryTile icon={node.icon} name={node.name} hue={label.hue} />
                <button
                  type="button"
                  disabled={childCount === 0 || searching}
                  onClick={() => toggle(node.id)}
                  tabIndex={-1}
                  className="min-w-0 flex-1 text-left enabled:cursor-pointer"
                >
                  <span className="block truncate text-sm font-medium text-paper">{node.name}</span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {childCount > 0 && `${pluralize(childCount, "subcategoría", "subcategorías")} · `}
                    {total > 0 ? pluralize(total, "movimiento", "movimientos") : "Sin movimientos"}
                  </span>
                </button>
                {childCount > 0 && !searching && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-expanded={isOpen}
                    aria-controls={childrenId}
                    aria-label={`${isOpen ? "Ocultar" : "Mostrar"} subcategorías de ${node.name}`}
                    onClick={() => toggle(node.id)}
                    className="text-muted-foreground"
                  >
                    <ChevronDown className={cn("transition-transform", isOpen && "rotate-180")} />
                  </Button>
                )}
                {rowMenu(node, 0, childCount)}
              </div>
              {errorFor(node.id)}

              {childCount > 0 && isOpen && (
                <ul
                  id={childrenId}
                  aria-label={`Subcategorías de ${node.name}`}
                  className="mb-2 ml-[1.9rem] border-l border-foreground/[0.06] pl-3"
                >
                  {node.children.map((child) => {
                    const childLabel = labels.get(child.id)!
                    const count = movementCounts[child.id] ?? 0
                    return (
                      <li key={child.id}>
                        <div className="flex items-center gap-3 py-1.5 pr-2">
                          <CategoryTile
                            icon={child.icon}
                            name={child.name}
                            hue={childLabel.hue}
                            small
                          />
                          <span className="min-w-0 flex-1 truncate text-sm">{child.name}</span>
                          {count > 0 && (
                            <span className="text-muted-foreground text-xs tabular-nums">
                              {count}
                            </span>
                          )}
                          {rowMenu(child, 1, 0)}
                        </div>
                        {errorFor(child.id)}
                      </li>
                    )
                  })}
                  {!searching && (
                    <li>
                      <button
                        type="button"
                        onClick={() => setDialog({ type: "create", parent: node })}
                        className="text-muted-foreground flex min-h-9 cursor-pointer items-center gap-2 rounded-md py-1.5 text-xs transition-colors hover:text-foreground"
                      >
                        <Plus className="size-3.5" aria-hidden />
                        Nueva subcategoría
                      </button>
                    </li>
                  )}
                </ul>
              )}
            </li>
          )
        })}

        {tree.length === 0 && (
          <li className="text-muted-foreground px-4 py-8 text-center text-sm">
            No tenés categorías activas de este tipo.
          </li>
        )}
        {tree.length > 0 && visibleTree.length === 0 && (
          <li className="text-muted-foreground px-4 py-8 text-center text-sm">
            Ninguna categoría coincide con &ldquo;{query}&rdquo;.
          </li>
        )}
      </ul>

      {archivadas.length > 0 && (
        <section className="space-y-2">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            aria-expanded={showArchived}
            className="text-muted-foreground flex cursor-pointer items-center gap-1 text-xs font-medium transition-colors hover:text-foreground"
          >
            <ChevronRight className={cn("size-3.5 transition-transform", showArchived && "rotate-90")} />
            Archivadas · {archivadas.length}
          </button>
          {showArchived && (
            <>
              <ul
                aria-label="Categorías archivadas"
                className="divide-y divide-foreground/[0.05] overflow-hidden rounded-xl bg-foreground/[0.02]"
              >
                {archivadas.map((c) => {
                  const label = labels.get(c.id)!
                  return (
                    <li key={c.id}>
                      <div className="flex items-center gap-3 py-2 pr-2 pl-3.5">
                        <CategoryTile icon={c.icon} name={c.name} hue={label.hue} small muted />
                        <span className="text-muted-foreground min-w-0 flex-1 truncate text-sm">
                          {label.parentName && (
                            <span className="opacity-70">{label.parentName} › </span>
                          )}
                          {c.name}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={pendingIds.has(c.id)}
                          onClick={() => handleArchivedToggle(c.id, true)}
                        >
                          <ArchiveRestore />
                          Desarchivar
                        </Button>
                      </div>
                      {errorFor(c.id)}
                    </li>
                  )
                })}
              </ul>
              <p className="text-muted-foreground text-xs">
                Las archivadas no aparecen al cargar un movimiento, pero los movimientos que ya las
                usaban las siguen mostrando. Desarchivar una subcategoría desarchiva también su
                categoría padre.
              </p>
            </>
          )}
        </section>
      )}

      <CategoryDialog
        kind={kind}
        categories={ofKind}
        movementCounts={movementCounts}
        mode={dialog}
        onClose={closeDialog}
      />
    </div>
  )
}
