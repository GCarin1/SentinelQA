import type { Cookie } from 'electron'
import { expect, it } from 'vitest'
import { toLogin } from '../src/main/browsers/login'

const cookie = (patch: Partial<Cookie>): Cookie => ({ name: 'sessao', value: 'v', domain: 'app.test', path: '/', sameSite: 'unspecified', ...patch }) as Cookie

it('converte os cookies para o navegador externo', () => {
  const { cookies } = toLogin(
    [
      cookie({ httpOnly: true, secure: true, sameSite: 'strict', expirationDate: 1_900_000_000 }),
      cookie({ domain: '.app.test', secure: true, sameSite: 'no_restriction' }),
      cookie({ secure: false, sameSite: 'no_restriction' }),
    ],
    '',
    {},
  )
  expect(cookies[0]).toEqual({ name: 'sessao', value: 'v', domain: 'app.test', path: '/', expires: 1_900_000_000, httpOnly: true, secure: true, sameSite: 'Strict' })
  expect(cookies[1]).toMatchObject({ domain: '.app.test', expires: -1, sameSite: 'None' })
  expect(cookies[2]).toMatchObject({ sameSite: 'Lax' })
})

it('leva o armazenamento só da página aberta', () => {
  expect(toLogin([], 'https://app.test/painel?x=1', { token: 'abc' }).origins).toEqual([
    { origin: 'https://app.test', localStorage: [{ name: 'token', value: 'abc' }] },
  ])
  expect(toLogin([], '', { token: 'abc' }).origins).toEqual([])
  expect(toLogin([], 'https://app.test', {}).origins).toEqual([])
})
