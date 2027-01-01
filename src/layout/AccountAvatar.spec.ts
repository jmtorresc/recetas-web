import { enableAutoUnmount } from '@vue/test-utils'
import { afterEach, expect, it } from 'vitest'
import type { Account } from '@/api/types'
import { render } from '@/testing/render'
import AccountAvatar from './AccountAvatar.vue'

enableAutoUnmount(afterEach)

const account = (changes: Partial<Account>): Account => ({
  id: 'u1',
  name: 'Ana María López',
  email: 'ana@example.org',
  avatar_url: null,
  locale: 'es',
  theme: 'system',
  is_admin: false,
  ...changes,
})

it('sin foto salen las iniciales del primer nombre y del último', async () => {
  const avatar = render(AccountAvatar, { account: account({}), size: 40 })
  expect(avatar.text()).toBe('AL')
  await avatar.setProps({ account: account({ name: ' ana ' }) })
  expect(avatar.text()).toBe('A')
})

it('con foto sale la foto, y las iniciales si no se puede cargar', async () => {
  const avatar = render(AccountAvatar, { account: account({ avatar_url: '/uno.webp' }), size: 40 })
  expect(avatar.get('img').attributes('src')).toBe('/uno.webp')
  expect(avatar.text()).toBe('')

  await avatar.get('img').trigger('error')
  expect(avatar.find('img').exists()).toBe(false)
  expect(avatar.text()).toBe('AL')

  // Otra foto se vuelve a intentar
  await avatar.setProps({ account: account({ avatar_url: '/dos.webp' }) })
  expect(avatar.get('img').attributes('src')).toBe('/dos.webp')
})
