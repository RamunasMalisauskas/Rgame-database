import type { Dispatch, SetStateAction } from 'react'
import {
  createGame,
  deleteGame,
  explainWriteError,
  updateGame,
  updateTag,
} from './api.ts'
import {
  columnsFromGames,
  combinedGroup,
  combinedLinkOf,
  isPreordered,
  locationSection,
  oldestGame,
  patchForLocation,
  planBox,
  sectionForGame,
  splitTags,
  tagsWithCombined,
  textOf,
  userTagText,
  type ColumnRoles,
} from './games.ts'
import type { ColumnSource, Game } from '../types.ts'

export type Panel =
  | { mode: 'closed' }
  | { mode: 'create' }
  | { mode: 'detail' | 'edit'; key: string }

type GameStore = {
  selected: Game | null
  panel: Panel
  columnSource: ColumnSource
  setGames: Dispatch<SetStateAction<Game[]>>
  setColumns: Dispatch<SetStateAction<string[]>>
  setColumnSource: Dispatch<SetStateAction<ColumnSource>>
  setPanel: Dispatch<SetStateAction<Panel>>
  setBusy: Dispatch<SetStateAction<boolean>>
  setWriteError: Dispatch<SetStateAction<string>>
}

export function gameKey(game: Game, index: number): string {
  return game.id ? `id:${game.id}` : `row:${index}`
}

export function loadErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load games.'
}

export function libraryCount(ready: boolean, filtering: boolean, shown: number, total: number): string {
  if (!ready) return 'Loading'
  if (filtering) return `${shown} of ${total}`
  return `${total} ${total === 1 ? 'game' : 'games'}`
}

export function selectedGame(games: Game[], panel: Panel): Game | null {
  if (panel.mode === 'closed' || panel.mode === 'create') return null
  return games.find((game, index) => gameKey(game, index) === panel.key) ?? null
}

export function replaceGame(games: Game[], next: Game): Game[] {
  const index = games.findIndex((game) => game.id === next.id)
  if (index === -1) return [next, ...games]
  const copy = games.slice()
  copy[index] = next
  return copy
}

export function openGame(game: Game, index: number, store: Pick<GameStore, 'setWriteError' | 'setPanel'>): void {
  store.setWriteError('')
  store.setPanel({ mode: 'detail', key: gameKey(game, index) })
}

export function editGame(game: Game, index: number, store: Pick<GameStore, 'setWriteError' | 'setPanel'>): void {
  store.setWriteError('')
  store.setPanel({ mode: 'edit', key: gameKey(game, index) })
}

export async function saveTag(
  nextTag: string,
  games: Game[],
  roles: ColumnRoles,
  store: GameStore,
): Promise<void> {
  const current = store.selected
  if (!current?.id) return
  const tagColumn = roles.tag
  const previousLink = tagColumn ? combinedLinkOf(textOf(current[tagColumn])) : null
  const nextLink = combinedLinkOf(nextTag)
  store.setBusy(true)
  store.setWriteError('')
  try {
    const saved = await updateTag(current.id, nextTag, current)
    store.setGames((list) => replaceGame(list, saved))
    if (tagColumn && previousLink && previousLink !== current.id && nextLink === null) {
      const partner = games.find((game) => game.id === previousLink)
      const partnerLink = partner ? combinedLinkOf(textOf(partner[tagColumn])) : null
      if (partner && tagColumn && partnerLink === current.id) {
        const cleared = tagsWithCombined(userTagText(textOf(partner[tagColumn])), null)
        const savedPartner = await updateTag(partner.id, cleared, partner)
        store.setGames((list) => replaceGame(list, savedPartner))
      }
    }
  } catch (error) {
    store.setWriteError(error instanceof Error ? error.message : 'Could not update the tag.')
  } finally {
    store.setBusy(false)
  }
}

async function syncMember(
  game: Game,
  linkedTo: string,
  moveTo: string | null,
  roles: ColumnRoles,
  store: Pick<GameStore, 'setGames'>,
): Promise<void> {
  const tagColumn = roles.tag
  if (!tagColumn || !game.id) return
  const patch: Record<string, string> = {}
  const nextTag = tagsWithCombined(textOf(game[tagColumn]), linkedTo || null)
  if (splitTags(nextTag).join(', ') !== splitTags(textOf(game[tagColumn])).join(', ')) {
    patch[tagColumn] = nextTag
  }
  if (
    moveTo !== null &&
    roles.location &&
    textOf(game[roles.location]).trim() !== moveTo.trim()
  ) {
    patch[roles.location] = moveTo
  }
  if (Object.keys(patch).length === 0) return
  const saved = await updateGame(game.id, patch, game)
  store.setGames((current) => replaceGame(current, saved))
}

export async function saveGame(
  draft: Record<string, string>,
  memberIds: string[],
  games: Game[],
  roles: ColumnRoles,
  store: GameStore,
): Promise<void> {
  store.setBusy(true)
  store.setWriteError('')
  try {
    if (store.panel.mode === 'create') {
      const created = await createGame(draft)
      store.setGames((current) => [...current, created])
      if (store.columnSource === 'default') {
        const inferred = columnsFromGames([created])
        if (inferred.length > 0) store.setColumns(inferred)
      }
      store.setColumnSource('sheet')
      store.setPanel(created.id ? { mode: 'detail', key: `id:${created.id}` } : { mode: 'closed' })
      return
    }
    const current = store.selected
    if (current?.id) {
      const plan = planBox(current, memberIds, games, roles)
      const byId = new Map(games.filter((game) => game.id).map((game) => [game.id, game]))
      const nextDraft = { ...draft }
      if (roles.tag) nextDraft[roles.tag] = tagsWithCombined(draft[roles.tag] ?? '', plan.mainId || null)
      const saved = await updateGame(current.id, nextDraft, current)
      store.setGames((currentGames) => replaceGame(currentGames, saved))

      const locationColumn = roles.location
      const moveTo =
        locationColumn &&
        textOf(current[locationColumn]).trim() !== (nextDraft[locationColumn] ?? '').trim()
          ? (nextDraft[locationColumn] ?? '')
          : null
      for (const id of plan.memberIds) {
        if (id === current.id) continue
        const member = byId.get(id)
        if (member) await syncMember(member, plan.mainId, moveTo, roles, store)
      }
      for (const id of plan.dropIds) {
        const member = byId.get(id)
        if (member) await syncMember(member, '', null, roles, store)
      }
      store.setPanel({ mode: 'detail', key: `id:${saved.id}` })
    }
  } catch (error) {
    const action = store.panel.mode === 'create' ? 'create' : 'update'
    store.setWriteError(explainWriteError(action, error))
  } finally {
    store.setBusy(false)
  }
}

export function locationRenameDetail(title: string, games: Game[], roles: ColumnRoles): string {
  const members = games.filter((game) => sectionForGame(game, roles) === title)
  const count = `${members.length} ${members.length === 1 ? 'game' : 'games'}`
  if (title === locationSection('at friend')) {
    return `Replaces the place on ${count}. Names such as at Adomas become this name.`
  }
  if (title === 'Preordered' && members.some((game) => isPreordered(game, roles))) {
    return `Updates ${count}. The preordered tag is removed so they follow the new name.`
  }
  return `Updates the location of ${count}.`
}

export async function renameLocation(
  title: string,
  nextName: string,
  games: Game[],
  roles: ColumnRoles,
  store: Pick<GameStore, 'setGames' | 'setBusy' | 'setWriteError'>,
): Promise<boolean> {
  const locationColumn = roles.location
  const next = nextName.trim()
  if (!locationColumn || !next) return false
  if (next.toLowerCase() === title.toLowerCase() && locationSection(next) === title) return true

  const members = games.filter((game) => sectionForGame(game, roles) === title)
  const pending = members.filter((game) => game.id)
  const skipped = members.length - pending.length
  const dropPreordered = title === 'Preordered' && locationSection(next) !== 'Preordered'

  store.setBusy(true)
  store.setWriteError('')
  try {
    for (const game of pending) {
      const patch: Record<string, string> = { [locationColumn]: next }
      if (dropPreordered && roles.tag && isPreordered(game, roles)) {
        patch[roles.tag] = splitTags(textOf(game[roles.tag]))
          .filter((tag) => tag.toLowerCase() !== 'preordered')
          .join(', ')
      }
      const saved = await updateGame(game.id, patch, game)
      store.setGames((current) => replaceGame(current, saved))
    }
    if (skipped > 0) {
      const noun = skipped === 1 ? 'game has' : 'games have'
      store.setWriteError(`${skipped} ${noun} no id, so the sheet could not update ${skipped === 1 ? 'it' : 'them'}.`)
      return false
    }
    return true
  } catch (error) {
    store.setWriteError(explainWriteError('update', error))
    return false
  } finally {
    store.setBusy(false)
  }
}

export async function moveBox(
  game: Game,
  title: string,
  games: Game[],
  roles: ColumnRoles,
  store: Pick<GameStore, 'setGames' | 'setBusy' | 'setWriteError'>,
): Promise<boolean> {
  if (!roles.location) return false
  const members = combinedGroup(game, games, roles).filter((item) => item.id)
  const pending = members.filter((item) => {
    const patch = patchForLocation(item, title, roles)
    if (!patch) return false
    return Object.entries(patch).some(([key, value]) => textOf(item[key]) !== value)
  })
  if (pending.length === 0) return true

  store.setBusy(true)
  store.setWriteError('')
  store.setGames((list) =>
    list.map((item) => {
      const patch = pending.some((member) => member.id === item.id)
        ? patchForLocation(item, title, roles)
        : null
      return patch ? { ...item, ...patch } : item
    }),
  )
  try {
    for (const item of pending) {
      const patch = patchForLocation(item, title, roles)
      if (!patch) continue
      const saved = await updateGame(item.id, patch, item)
      store.setGames((list) => replaceGame(list, saved))
    }
    return true
  } catch (error) {
    store.setWriteError(explainWriteError('update', error))
    return false
  } finally {
    store.setBusy(false)
  }
}

export async function removeGame(
  games: Game[],
  roles: ColumnRoles,
  store: GameStore,
): Promise<void> {
  if (!store.selected?.id) return
  const id = store.selected.id
  const remaining = combinedGroup(store.selected, games, roles).filter(
    (game) => game.id && game.id !== id,
  )
  store.setBusy(true)
  store.setWriteError('')
  try {
    await deleteGame(id)
    store.setGames((current) => current.filter((game) => game.id !== id))
    if (remaining.length >= 2) {
      const main = oldestGame(remaining, roles)
      if (main) {
        for (const member of remaining) await syncMember(member, main.id, null, roles, store)
      }
    } else if (remaining.length === 1 && remaining[0]) {
      await syncMember(remaining[0], '', null, roles, store)
    }
    store.setPanel({ mode: 'closed' })
  } catch (error) {
    store.setWriteError(explainWriteError('delete', error))
  } finally {
    store.setBusy(false)
  }
}
