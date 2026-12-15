"use client"

import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react"
import { Plus, Tag, X } from "lucide-react"

import { TagBadge } from "@/components/tag-badges"
import { MAX_TAGS_PER_MOVEMENT, normalizeTagName, TAG_MAX_LENGTH } from "@/lib/schemas"
import { cn } from "@/lib/utils"
import type { TagSummary } from "@/server/queries"

type Props = {
  id: string
  name?: string
  value: string[]
  onChange: (next: string[]) => void
  availableTags: TagSummary[]
  invalid?: boolean
  maxTags?: number
}

type Option =
  | { type: "existing"; name: string }
  | { type: "create"; name: string }

/**
 * Selector liviano de etiquetas para el formulario de ingresos y egresos:
 * muestra las etiquetas elegidas como badges removibles, sugiere las existentes
 * como badges de color estilo ClickUp y permite crear nuevas al vuelo.
 */
export function TagInput({
  id,
  name = "tags",
  value,
  onChange,
  availableTags,
  invalid,
  maxTags = MAX_TAGS_PER_MOVEMENT,
}: Props) {
  const [inputValue, setInputValue] = useState("")
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  const atLimit = value.length >= maxTags
  const rawStripped = inputValue.trim().replace(/^#+/, "").trim().replace(/\s+/g, " ")
  const tooLong = rawStripped.length > TAG_MAX_LENGTH
  const normalized = normalizeTagName(inputValue)
  const search = rawStripped.toLowerCase()

  const colorByName = useMemo(
    () => new Map(availableTags.map((t) => [t.name, t.color ?? null])),
    [availableTags],
  )

  const options: Option[] = useMemo(() => {
    if (atLimit) return []
    const selectedSet = new Set(value)
    const matching = availableTags
      .filter((t) => !selectedSet.has(t.name) && (search === "" || t.name.includes(search)))
      .map((t): Option => ({ type: "existing", name: t.name }))

    if (
      normalized !== null &&
      !selectedSet.has(normalized) &&
      !availableTags.some((t) => t.name === normalized)
    ) {
      return [...matching, { type: "create", name: normalized }]
    }
    return matching
  }, [atLimit, availableTags, normalized, search, value])

  const clampedActive = options.length === 0 ? -1 : Math.min(activeIndex, options.length - 1)

  function addTag(raw: string) {
    if (value.length >= maxTags) return
    const nextName = normalizeTagName(raw)
    if (!nextName) return
    if (!value.includes(nextName)) {
      onChange([...value, nextName])
    }
    setInputValue("")
    setActiveIndex(0)
  }

  function removeTag(tagName: string) {
    onChange(value.filter((t) => t !== tagName))
  }

  function handleInputChange(nextRaw: string) {
    if (nextRaw.includes(",")) {
      const parts = nextRaw.split(",")
      const trailing = parts.pop() ?? ""
      let nextList = value
      for (const part of parts) {
        if (nextList.length >= maxTags) break
        const clean = normalizeTagName(part)
        if (clean && !nextList.includes(clean)) {
          nextList = [...nextList, clean]
        }
      }
      if (nextList !== value) onChange(nextList)
      setInputValue(trailing)
      setActiveIndex(0)
      setOpen(true)
      return
    }
    setInputValue(nextRaw)
    setActiveIndex(0)
    setOpen(true)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      if (options.length === 0) return
      e.preventDefault()
      setOpen(true)
      setActiveIndex((i) => Math.min(i + 1, options.length - 1))
    } else if (e.key === "ArrowUp") {
      if (options.length === 0) return
      e.preventDefault()
      setOpen(true)
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === "Enter") {
      e.preventDefault()
      if (open && clampedActive >= 0 && options[clampedActive]) {
        addTag(options[clampedActive].name)
      } else if (normalized) {
        addTag(normalized)
      }
    } else if (e.key === ",") {
      e.preventDefault()
      if (normalized) addTag(normalized)
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
      }
    } else if (e.key === "Backspace" && inputValue === "" && value.length > 0) {
      e.preventDefault()
      onChange(value.slice(0, -1))
    }
  }

  const showDropdown = open && !atLimit && options.length > 0

  return (
    <div
      ref={containerRef}
      className="relative"
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node | null)) {
          setOpen(false)
        }
      }}
    >
      {value.map((t) => (
        <input key={t} type="hidden" name={name} value={t} />
      ))}

      {/* Contenedor único: las etiquetas elegidas viven inline adentro del mismo
          campo para no duplicar altura vertical. */}
      <div
        onClick={() => inputRef.current?.focus()}
        className={cn(
          "flex min-h-10 w-full cursor-text flex-wrap items-center gap-1.5 rounded-lg border bg-foreground/[0.025] px-2.5 py-1.5 transition-colors",
          invalid || tooLong
            ? "border-destructive/60"
            : "border-foreground/[0.08] hover:border-foreground/[0.14] focus-within:border-foreground/25 focus-within:bg-foreground/[0.035]",
          atLimit && "cursor-default opacity-85",
        )}
      >
        {value.length === 0 && (
          <Tag aria-hidden className="size-3.5 shrink-0 text-muted-foreground/70" />
        )}

        {value.map((t) => (
          <TagBadge
            key={t}
            name={t}
            color={colorByName.get(t)}
            className="h-6 pr-1 pl-2 text-xs"
          >
            <button
              type="button"
              aria-label={`Quitar etiqueta ${t}`}
              onClick={(e) => {
                e.stopPropagation()
                removeTag(t)
              }}
              className="inline-flex size-4 cursor-pointer items-center justify-center rounded-full opacity-75 transition-opacity hover:opacity-100"
            >
              <X className="size-3" />
            </button>
          </TagBadge>
        ))}

        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={showDropdown ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            showDropdown && clampedActive >= 0 ? `${listId}-${clampedActive}` : undefined
          }
          aria-invalid={invalid || tooLong || undefined}
          autoComplete="off"
          disabled={atLimit}
          placeholder={
            atLimit
              ? `Máximo ${maxTags} etiquetas`
              : value.length > 0
                ? "Añadir…"
                : "Buscar o crear etiquetas…"
          }
          value={inputValue}
          onFocus={() => setOpen(true)}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          className="h-6 min-w-24 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed"
        />
      </div>

      {tooLong && (
        <p className="mt-1 text-xs text-destructive">
          Cada etiqueta puede tener hasta {TAG_MAX_LENGTH} caracteres.
        </p>
      )}

      {showDropdown && (
        <div className="absolute z-50 mt-1.5 w-full rounded-xl border border-foreground/[0.09] bg-obsidian p-2 shadow-2xl shadow-black/50 animate-in fade-in-0 zoom-in-95 duration-100">
          <div className="flex items-center justify-between px-1 pb-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Elegí o creá una etiqueta
            </span>
            <span className="text-[10px] text-muted-foreground/70">Enter o ,</span>
          </div>
          <ul
            id={listId}
            role="listbox"
            aria-label="Sugerencias de etiquetas"
            className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto overscroll-contain p-0.5"
          >
            {options.map((opt, idx) => {
              const active = idx === clampedActive
              return (
                <li
                  key={`${opt.type}-${opt.name}`}
                  id={`${listId}-${idx}`}
                  role="option"
                  aria-selected={active}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    addTag(opt.name)
                  }}
                  onMouseMove={() => setActiveIndex(idx)}
                  className={cn(
                    "inline-flex cursor-pointer items-center rounded-full transition-all duration-150 active:scale-[0.97]",
                    opt.type === "create"
                      ? cn(
                          "h-6 gap-1 border border-dashed border-foreground/20 px-2.5 text-xs text-muted-foreground hover:border-foreground/40 hover:text-paper",
                          active && "border-foreground/40 bg-foreground/[0.06] text-paper",
                        )
                      : "hover:brightness-110",
                  )}
                >
                  {opt.type === "create" ? (
                    <>
                      <Plus className="size-3 shrink-0" aria-hidden />
                      <span>Crear «{opt.name}»</span>
                    </>
                  ) : (
                    <TagBadge
                      name={opt.name}
                      color={colorByName.get(opt.name)}
                      className={cn("h-6", active && "ring-1 ring-current brightness-110")}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
