import { useEffect, useId, useState, type FormEvent } from 'react'
import { NameSuggest } from './NameSuggest.tsx'
import {
  combinedGroup,
  combinedLinkOf,
  compareGameAge,
  draftFromGame,
  emptyDraft,
  formatCell,
  isLocationColumn,
  isLongText,
  isYesNoColumn,
  labelFor,
  locationChoices,
  oldestGame,
  tagsWithCombined,
  textOf,
  titleOf,
  userTagText,
  yesNoLabel,
  yesNoValue,
  type ColumnRoles,
} from '../lib/games.ts'
import type { ColumnSource, Game } from '../types.ts'

export type DialogMode = 'detail' | 'edit' | 'create'

type GameDialogProps = {
  mode: DialogMode
  game: Game | null
  games: Game[]
  columns: string[]
  roles: ColumnRoles
  tags: string[]
  columnSource: ColumnSource
  busy: boolean
  error: string
  onClose: () => void
  onEdit: () => void
  onSaveTag: (tag: string) => void
  onSave: (draft: Record<string, string>, memberIds: string[]) => void
  onDelete: () => void
}

export function GameDialog({
  mode,
  game,
  games,
  columns,
  roles,
  tags,
  columnSource,
  busy,
  error,
  onClose,
  onEdit,
  onSaveTag,
  onSave,
  onDelete,
}: GameDialogProps) {
  const titleId = useId()
  const tagListId = useId()
  const [draft, setDraft] = useState<Record<string, string>>(() => {
    const next = game ? draftFromGame(game, columns) : emptyDraft(columns)
    if (roles.tag && next[roles.tag]) next[roles.tag] = userTagText(next[roles.tag])
    return next
  })
  const [combinedLink, setCombinedLink] = useState<string | null>(() =>
    roles.tag && game ? combinedLinkOf(textOf(game[roles.tag])) : null,
  )
  const [memberIds, setMemberIds] = useState<string[]>(() => {
    if (mode !== 'edit' || !game) return []
    return combinedGroup(game, games, roles)
      .map((item) => item.id)
      .filter((id) => id && id !== game.id)
  })
  const [tagValue, setTagValue] = useState(() =>
    roles.tag && game ? userTagText(textOf(game[roles.tag])) : '',
  )
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const fields = columns.filter((column) => column !== roles.id)
  const title = mode === 'create' ? 'Add a game' : game ? titleOf(game, roles) : 'Game'
  const savedTag = roles.tag && game ? userTagText(textOf(game[roles.tag])) : ''
  const canIdentify = Boolean(game?.id)
  const chosen = new Set(memberIds)
  const listed = memberIds
    .map((id) => games.find((item) => item.id === id))
    .filter((item): item is Game => Boolean(item))
    .sort((a, b) => compareGameAge(a, b, roles))
  const roster = game ? [game, ...listed.filter((item) => item.id !== game.id)] : listed
  const mainGame = roster.length >= 2 ? oldestGame(roster, roles) : null
  const available = games
    .filter((item) => item.id && item.id !== game?.id && !chosen.has(item.id))
    .map((item) => ({ id: item.id, title: titleOf(item, roles) }))
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }))

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (roles.name && !draft[roles.name]?.trim()) {
      setFormError('Enter a name.')
      return
    }
    const hasValue = fields.some((column) => draft[column]?.trim())
    if (!hasValue) {
      setFormError('Enter at least one field.')
      return
    }
    const payload: Record<string, string> = {}
    for (const column of fields) payload[column] = draft[column] ?? ''
    setFormError('')
    onSave(payload, mode === 'edit' ? memberIds : [])
  }

  return (
    <div className="backdrop" onClick={() => { if (!busy) onClose() }}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="dialog-head">
          <div>
            <p className="eyebrow">{mode === 'create' ? 'New row' : 'Library'}</p>
            <h2 id={titleId}>{title}</h2>
          </div>
          <button type="button" className="btn secondary sm" onClick={onClose} disabled={busy}>
            Close
          </button>
        </header>

        {mode === 'detail' && game ? (
          <div className="dialog-body">
            <dl className="facts">
              {fields.filter((column) => column !== roles.tag).map((column) => (
                <div key={column}>
                  <dt>{labelFor(column)}</dt>
                  <dd className={isLongText(column) ? 'pre' : undefined}>
                    {isYesNoColumn(column)
                      ? yesNoLabel(textOf(game[column]))
                      : formatCell(game[column])}
                  </dd>
                </div>
              ))}
            </dl>

            {roles.tag ? (
              <form
                className="tag-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  onSaveTag(tagsWithCombined(tagValue.trim(), combinedLink))
                }}
              >
                <label htmlFor="tag-editor">Tag</label>
                {combinedLink !== null ? (
                  <p className="tag-pills">
                    <span className="tag-pill">
                      Combined
                      <button
                        type="button"
                        aria-label="Remove Combined"
                        disabled={!canIdentify || busy}
                        onClick={() => {
                          setCombinedLink(null)
                          onSaveTag(tagsWithCombined(tagValue.trim(), null))
                        }}
                      >
                        ×
                      </button>
                    </span>
                  </p>
                ) : null}
                <div className="tag-row">
                  <input
                    id="tag-editor"
                    list={tagListId}
                    value={tagValue}
                    placeholder="Add a tag"
                    disabled={!canIdentify || busy}
                    onChange={(event) => setTagValue(event.target.value)}
                  />
                  <button type="submit" className="btn sm" disabled={!canIdentify || busy || tagValue.trim() === savedTag}>
                    {busy && !confirmDelete ? 'Saving…' : 'Save tag'}
                  </button>
                </div>
                {!canIdentify ? <p className="hint">This row has no id, so the sheet cannot update it.</p> : null}
              </form>
            ) : null}

            {game.id ? <p className="game-id">#{game.id}</p> : null}
            {error ? <p className="form-error" role="alert">{error}</p> : null}

            <div className="dialog-actions">
              {confirmDelete ? (
                <>
                  <p>Delete this game from the sheet?</p>
                  <button type="button" className="btn danger" onClick={onDelete} disabled={busy || !canIdentify}>
                    {busy ? 'Deleting…' : 'Delete'}
                  </button>
                  <button type="button" className="btn secondary" onClick={() => setConfirmDelete(false)} disabled={busy}>
                    Keep
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn" onClick={onEdit} disabled={busy}>
                    Edit
                  </button>
                  <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)} disabled={busy || !canIdentify}>
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <form className="dialog-body" onSubmit={handleSubmit}>
            {columnSource === 'default' && mode === 'create' ? (
              <p className="hint">
                These fields are a starting set. Once the sheet loads, the form follows your header row.
              </p>
            ) : null}
            {fields.map((column) => (
              <label key={column} className="field">
                <span>{labelFor(column)}</span>
                {isLocationColumn(column) ? (
                  <select
                    value={draft[column] ?? ''}
                    disabled={busy}
                    onChange={(event) => setDraft((current) => ({ ...current, [column]: event.target.value }))}
                  >
                    <option value="">Choose a location</option>
                    {locationChoices(draft[column] ?? '').map((location) => (
                      <option key={location} value={location}>{location}</option>
                    ))}
                  </select>
                ) : isYesNoColumn(column) ? (
                  <select
                    value={yesNoValue(draft[column] ?? '')}
                    disabled={busy}
                    onChange={(event) => setDraft((current) => ({ ...current, [column]: event.target.value }))}
                  >
                    <option value="">—</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                ) : isLongText(column) ? (
                  <textarea
                    rows={4}
                    value={draft[column] ?? ''}
                    disabled={busy}
                    onChange={(event) => setDraft((current) => ({ ...current, [column]: event.target.value }))}
                  />
                ) : mode === 'create' && column === roles.name ? (
                  <NameSuggest
                    value={draft[column] ?? ''}
                    disabled={busy}
                    onChange={(value) => setDraft((current) => ({ ...current, [column]: value }))}
                  />
                ) : (
                  <input
                    value={draft[column] ?? ''}
                    list={column === roles.tag ? tagListId : undefined}
                    disabled={busy}
                    onChange={(event) => setDraft((current) => ({ ...current, [column]: event.target.value }))}
                  />
                )}
              </label>
            ))}
            {mode === 'edit' && roles.tag ? (
              <div className="field">
                <label>
                  <span>Combine with</span>
                  <select
                    value=""
                    disabled={busy || !canIdentify || available.length === 0}
                    onChange={(event) => {
                      const id = event.target.value
                      if (!id) return
                      const found = games.find((item) => item.id === id)
                      const extras = found
                        ? combinedGroup(found, games, roles)
                            .map((item) => item.id)
                            .filter((itemId) => itemId && itemId !== game?.id)
                        : [id]
                      setMemberIds((current) => {
                        const next = [...current]
                        for (const extra of extras) {
                          if (!next.includes(extra)) next.push(extra)
                        }
                        return next
                      })
                    }}
                  >
                    <option value="">{available.length === 0 ? 'No other games' : 'Add a game'}</option>
                    {available.map((item) => (
                      <option key={item.id} value={item.id}>{item.title}</option>
                    ))}
                  </select>
                </label>
                {listed.length > 0 ? (
                  <ul className="combine-list">
                    {listed.map((item) => (
                      <li key={item.id}>
                        <span>
                          {titleOf(item, roles)}
                          {mainGame?.id === item.id ? <em className="combine-main">main</em> : null}
                        </span>
                        <button
                          type="button"
                          className="btn secondary sm"
                          disabled={busy}
                          onClick={() => setMemberIds((current) => current.filter((id) => id !== item.id))}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="hint">
                  {mainGame
                    ? `Main game: ${titleOf(mainGame, roles)}. It is the oldest. Ratings and other tags stay as they are, and the games move together.`
                    : 'Add every game that should travel with this one. The oldest becomes the main game. Ratings and other tags stay as they are, and each game gains a Combined tag.'}
                </p>
              </div>
            ) : null}
            {formError ? <p className="form-error" role="alert">{formError}</p> : null}
            {error ? <p className="form-error" role="alert">{error}</p> : null}
            <div className="dialog-actions">
              <button type="submit" className="btn" disabled={busy}>
                {busy ? 'Saving…' : mode === 'create' ? 'Add game' : 'Save changes'}
              </button>
              <button type="button" className="btn secondary" onClick={onClose} disabled={busy}>
                Cancel
              </button>
            </div>
          </form>
        )}
        <datalist id={tagListId}>
          {tags.map((tag) => (
            <option key={tag} value={tag} />
          ))}
        </datalist>
      </div>
    </div>
  )
}
