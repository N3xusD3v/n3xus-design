/* N3XUS: todo e-mail sai em texto + HTML no padrao visual N3XUS.
   O texto puro vira paragrafos; o 1o paragrafo que e so uma URL vira o botao. */
import { N3X_MAIL_LAYOUT } from './n3xMailLayout.ts'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const URL_ONLY = /^\s*(https?:\/\/\S+)\s*$/
const linkify = (s: string) =>
  esc(s).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" style="color:#5cc8ff;">${u}</a>`)

export function n3xMailHtml(subject: string, text: string, cta = 'Abrir'): string {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b && b !== '—')
  let link = ''
  const paras: string[] = []
  for (const b of blocks) {
    const only = URL_ONLY.exec(b)
    if (only && !link) link = only[1]!
    else paras.push(b)
  }
  const pre = (paras[0] ?? subject).replace(/\s+/g, ' ').slice(0, 140)
  const tpl = N3X_MAIL_LAYOUT
  const pLine = tpl.split('\n').find((l) => l.includes('@@P@@')) ?? '@@P@@'
  const body = paras.map((p) => pLine.replace('@@P@@', linkify(p).replace(/\n/g, '<br>'))).join('\n')
  let html = tpl
    .replace(pLine, body)
    .replaceAll('@@PRE@@', esc(pre))
    .replace('@@LABEL@@', 'N3XUS DESIGN')
    .replace('@@TITLE@@', esc(subject))
    .replace('@@NOTE@@', '')
  if (link) html = html.replace('@@CTA@@', esc(cta)).replaceAll('@@LINK@@', esc(link))
  else html = html.replace(/<tr><td style="padding:6px 28px 8px 28px;">[\s\S]*?<\/td><\/tr>/, '')
  return html
}
