"use client"

import { playSound } from "@/lib/click-sound"
import { useActionState, useMemo, useState } from "react"
import { toast } from "sonner"
import { Search } from "lucide-react"

import { ColorSwatchField } from "@/components/color-swatch-field"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { useActionSuccess } from "@/hooks/use-action-success"
import { isCoarsePointer } from "@/hooks/use-visual-viewport"
import { hueColor, hueTint, paletteHue, resolveCategoryHue } from "@/lib/category-color"
import {
  CATEGORY_ICON_GROUPS,
  CATEGORY_ICONS,
  CategoryIcon,
  categoryIcon,
  type CategoryIconKey,
} from "@/lib/category-icons"
import { isLeafCategory, moveTargets, normalizeSearch } from "@/lib/category-tree"
import { cn } from "@/lib/utils"
import { createCategory, moveCategory, updateCategory } from "@/server/actions/categories"
import type { ActionResult } from "@/server/actions/result"
import type { Category } from "@/server/queries"

export type CategoryDialogMode =
  | { type: "create"; parent?: Category | null }
  | { type: "edit"; category: Category }
  | { type: "move"; category: Category }

type Props = {
  kind: "income" | "expense"
  categories: Category[]
  movementCounts: Record<string, number>
  mode: CategoryDialogMode | null
  onClose: () => void
}

const ROOT_PARENT_VALUE = "__root__"

export function CategoryDialog({ mode, onClose, ...rest }: Props) {
  return (
    <Dialog open={mode !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {mode && (
          <CategoryDialogForm
            key={JSON.stringify(mode)}
            mode={mode}
            onClose={onClose}
            {...rest}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function CategoryDialogForm({
  kind,
  categories,
  movementCounts,
  mode,
  onClose,
}: Omit<Props, "mode"> & { mode: CategoryDialogMode }) {
  const actionFor = { create: createCategory, edit: updateCategory, move: moveCategory }
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    actionFor[mode.type],
    null,
  )

  const editing = mode.type === "edit" ? mode.category : null
  const [name, setName] = useState(editing?.name ?? "")
  const [color, setColor] = useState(editing?.color ?? "")
  const [icon, setIcon] = useState(editing?.icon ?? "")
  const [parentId, setParentId] = useState(
    mode.type === "move"
      ? (mode.category.parentId ?? "")
      : mode.type === "create"
        ? (mode.parent?.id ?? "")
        : "",
  )

  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const parent = parentId ? (byId.get(parentId) ?? null) : null
  const isChild = mode.type === "edit" ? mode.category.parentId !== null : parent !== null
  const editingParent = editing?.parentId ? (byId.get(editing.parentId) ?? null) : null

  useActionSuccess(state, () => {
    playSound("success")
    toast.success(
      mode.type === "create"
        ? parent
          ? "Subcategoría creada"
          : "Categoría creada"
        : mode.type === "edit"
          ? "Categoría guardada"
          : "Categoría movida",
    )
    onClose()
  })

  // Sólo las de primer nivel activas pueden recibir hijas. Al crear se ofrecen
  // todas; al mover, las que no rompen los dos niveles.
  const parentOptions =
    mode.type === "move"
      ? moveTargets(categories, mode.category.id)
      : categories.filter((c) => c.parentId === null && !c.archived)

  const receivingParent = mode.type === "edit" ? undefined : (parent ?? undefined)
  const movementsToMove =
    receivingParent && isLeafCategory(categories, receivingParent.id)
      ? (movementCounts[receivingParent.id] ?? 0)
      : 0

  // El color que se va a ver: el elegido, o el automático (del padre o del nombre).
  const automaticHue =
    mode.type === "edit"
      ? resolveCategoryHue({ name: name || mode.category.name, color: null }, editingParent)
      : parent
        ? resolveCategoryHue(parent, null)
        : resolveCategoryHue({ name: name || "Nueva", color: null }, null)
  const previewHue = paletteHue(color) ?? automaticHue
  const hasIcon = categoryIcon(icon) !== null

  const title =
    mode.type === "create"
      ? parent
        ? "Nueva subcategoría"
        : "Nueva categoría"
      : mode.type === "edit"
        ? "Editar categoría"
        : "Mover categoría"

  return (
    <form
      action={action}
      className="space-y-5"
      onChange={(e) => {
        const target = e.target
        if (!(target instanceof HTMLInputElement)) return
        if (target.name === "color") setColor(target.value)
        if (target.name === "icon") setIcon(target.value)
      }}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {mode.type === "create" &&
            (kind === "income"
              ? "Una categoría para tus ingresos."
              : "Una categoría para tus egresos.")}
          {mode.type === "edit" && "El nombre, el color y el icono."}
          {mode.type === "move" &&
            `Dónde va ${mode.category.name}. Sus movimientos no cambian de categoría.`}
        </DialogDescription>
      </DialogHeader>

      <input type="hidden" name="kind" value={kind} />
      {mode.type !== "create" && <input type="hidden" name="id" value={mode.category.id} />}
      {mode.type !== "edit" && <input type="hidden" name="parentId" value={parentId} />}

      {mode.type !== "move" && (
        <>
          {/* Vista previa: cómo va a quedar en la lista, mientras se elige. */}
          <div className="flex items-center gap-3 rounded-xl bg-foreground/[0.03] px-3.5 py-3">
            <span
              aria-hidden
              className="flex size-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: hueTint(previewHue), color: hueColor(previewHue) }}
            >
              {hasIcon ? (
                <CategoryIcon icon={icon} className="size-5" />
              ) : (
                <span className="text-sm font-semibold">
                  {(name.trim()[0] ?? "?").toUpperCase()}
                </span>
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-paper">
                {name.trim() || "Nombre de la categoría"}
              </p>
              <p className="text-muted-foreground truncate text-xs">
                {mode.type === "edit"
                  ? editingParent
                    ? `Dentro de ${editingParent.name}`
                    : "Categoría principal"
                  : parent
                    ? `Dentro de ${parent.name}`
                    : "Categoría principal"}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="category-name">Nombre</Label>
            <Input
              id="category-name"
              name="name"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={kind === "income" ? "Ej.: Sueldo" : "Ej.: Supermercado"}
              autoFocus={!isCoarsePointer()}
              className="h-10"
            />
          </div>
        </>
      )}

      {mode.type !== "edit" && (
        <div className="space-y-2">
          <Label htmlFor="category-parent">{mode.type === "move" ? "Mover a" : "Ubicación"}</Label>
          <div>
            <Select
              value={parentId || ROOT_PARENT_VALUE}
              onValueChange={(value) => setParentId(!value || value === ROOT_PARENT_VALUE ? "" : value)}
              disabled={mode.type === "move" && !isLeafCategory(categories, mode.category.id)}
              items={Object.fromEntries([
                [
                  ROOT_PARENT_VALUE,
                  mode.type === "move" ? "Primer nivel (sin categoría padre)" : "Categoría principal",
                ],
                ...parentOptions.map((c) => [
                  c.id,
                  mode.type === "move" ? c.name : `Subcategoría de ${c.name}`,
                ]),
              ])}
            >
              <SelectTrigger id="category-parent" className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={ROOT_PARENT_VALUE}>
                    {mode.type === "move" ? "Primer nivel (sin categoría padre)" : "Categoría principal"}
                  </SelectItem>
                  {parentOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {mode.type === "move" ? c.name : `Subcategoría de ${c.name}`}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          {mode.type === "move" && !isLeafCategory(categories, mode.category.id) && (
            <p className="text-muted-foreground text-xs">
              Tiene subcategorías, así que sólo puede estar en el primer nivel.
            </p>
          )}
        </div>
      )}

      {mode.type !== "move" && (
        <>
          <ColorSwatchField
            defaultValue={editing?.color ?? null}
            automaticHue={automaticHue}
            automaticLabel={isChild ? "Automático (el del padre)" : "Automático"}
          />
          <IconField defaultValue={editing?.icon ?? null} />
        </>
      )}

      {movementsToMove > 0 && receivingParent && (
        <fieldset className="space-y-2 rounded-lg bg-foreground/[0.03] px-3.5 py-3">
          <legend className="px-1 text-xs text-muted-foreground">
            {receivingParent.name} tiene {movementsToMove}{" "}
            {movementsToMove === 1 ? "movimiento" : "movimientos"}
          </legend>
          <p className="text-muted-foreground text-xs">
            Una categoría con subcategorías no lleva movimientos propios: ¿a cuál
            subcategoría pasan?
          </p>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input type="radio" name="movementsTo" value="general" defaultChecked />
            A una nueva &ldquo;General&rdquo;
          </label>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input type="radio" name="movementsTo" value="child" />
            {mode.type === "create"
              ? `A ${name.trim() ? `“${name.trim()}”` : "la que estás creando"}`
              : `A “${mode.category.name}”`}
          </label>
        </fieldset>
      )}

      {state && !state.ok && <p className="text-destructive text-sm">{state.message}</p>}

      <DialogFooter>
        <Button type="button" variant="ghost" sound="cancel" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />}
          {mode.type === "create" ? "Crear" : mode.type === "edit" ? "Guardar" : "Mover"}
        </Button>
      </DialogFooter>
    </form>
  )
}

const ICON_KEYS = Object.keys(CATEGORY_ICONS) as CategoryIconKey[]

function IconField({ defaultValue }: { defaultValue: string | null }) {
  const current =
    defaultValue && ICON_KEYS.includes(defaultValue as CategoryIconKey) ? defaultValue : ""
  const [query, setQuery] = useState("")
  const q = normalizeSearch(query)

  const matches = (key: CategoryIconKey) => {
    const def: { label: string; keywords?: string } = CATEGORY_ICONS[key]
    return q === "" || normalizeSearch(`${def.label} ${def.keywords ?? ""} ${key}`).includes(q)
  }
  const groups = CATEGORY_ICON_GROUPS.map((g) => {
    const keys = ICON_KEYS.filter((key) => CATEGORY_ICONS[key].group === g.key)
    return { ...g, keys, visible: keys.some(matches) }
  })
  const anyVisible = groups.some((g) => g.visible)

  return (
    <fieldset className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <legend className="text-xs text-muted-foreground">Icono</legend>
        <InputGroup className="w-44">
          <InputGroupAddon align="inline-start">
            <Search aria-hidden className="size-3.5" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            // Enter acá no tiene que mandar el formulario.
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            placeholder="Buscar icono"
            aria-label="Buscar icono"
            className="text-xs"
          />
        </InputGroup>
      </div>

      <div className="max-h-64 space-y-3 overflow-y-auto rounded-lg bg-foreground/[0.02] p-2">
        {/* El filtro oculta con `hidden` en vez de desmontar: un radio fuera
            del DOM no viaja en el FormData y se perdería el icono elegido. */}
        <div className="flex flex-wrap gap-1.5">
          <IconOption value="" label="Sin icono" defaultChecked={current === ""} />
        </div>
        {groups.map((g) => (
          <div key={g.key} className={cn("space-y-1.5", !g.visible && "hidden")}>
            <p className="text-muted-foreground px-0.5 text-[11px] font-medium tracking-wide uppercase">
              {g.label}
            </p>
            <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-9">
              {g.keys.map((key) => (
                <IconOption
                  key={key}
                  value={key}
                  label={CATEGORY_ICONS[key].label}
                  defaultChecked={current === key}
                  hidden={!matches(key)}
                />
              ))}
            </div>
          </div>
        ))}
        {!anyVisible && (
          <p className="text-muted-foreground px-1 py-4 text-center text-xs">
            Ningún icono coincide con &ldquo;{query}&rdquo;.
          </p>
        )}
      </div>
    </fieldset>
  )
}

function IconOption({
  value,
  label,
  defaultChecked,
  hidden = false,
}: {
  value: string
  label: string
  defaultChecked: boolean
  hidden?: boolean
}) {

  return (
    <label className={cn("relative cursor-pointer", hidden && "hidden")} title={label}>
      <input
        type="radio"
        name="icon"
        value={value}
        defaultChecked={defaultChecked}
        aria-label={label}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={cn(
          "flex size-9 items-center justify-center rounded-lg border border-transparent bg-foreground/[0.04] text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground",
          "peer-checked:border-white/30 peer-checked:bg-foreground/10 peer-checked:text-paper peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50",
        )}
      >
        {value ? <CategoryIcon icon={value} className="size-4" /> : <span className="text-xs">—</span>}
      </span>
    </label>
  )
}
