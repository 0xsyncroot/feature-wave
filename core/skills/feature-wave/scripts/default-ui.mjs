// The parts of the default control set (default-ui/) that open: one line in a place becomes the whole control, so a list, its
// chosen item, its closing and its keyboard names are right every time. proto-gen.mjs uses it for storyboards with "pack": "default".
//   {{icon:search}}
//   {{select key=reason label="Lý do" options="Sai kích cỡ|Hàng lỗi" placeholder="Chọn lý do" help="…" error="view=error: Chọn một lý do" optional disabled}}
//   {{combobox …}}     the same with a search box in the list          {{multiselect …}}  several choices, shown as tags; keys <key>_<option>
//   {{date key=day label="Ngày giao" month=2026-12 today=22 from=22}}   a month to pick a day from; "from": earlier days are off
//   {{menu key=m1 label="Thao tác" items="[pencil] Sửa > edit|[copy] Nhân bản|--|![trash-2] Xóa = dlg=del"}}   icon-only: icon=ellipsis label="…"
//   {{split key=s1 label="Lưu" do="> done" items="Lưu và tạo tiếp = saved=1|Lưu nháp"}}
// Option: "Label", "id: Label", "Label // second line"; "# Text" is a group heading. State holds the option's id (its letters without marks).
// Item: "[icon] Label", then "> place" to go there or "= k=v;k2=v2" to set state; "!" first = destructive; "--" = divider.
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICONS = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../default-ui/icons/icons.json'), 'utf8'));
export const esc = (s) => String(s).replace(/&(?!\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export const idOf = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'x';
const ALLOWED = {
  select: ['key', 'label', 'options', 'placeholder', 'help', 'error', 'state', 'optional', 'required', 'disabled'], date: ['key', 'label', 'month', 'today', 'from', 'to', 'help', 'error', 'state', 'optional', 'required'],
  menu: ['key', 'label', 'items', 'icon', 'quiet', 'primary'], split: ['key', 'label', 'items', 'do', 'plain'],
};
ALLOWED.combobox = ALLOWED.multiselect = ALLOWED.select;

export function expandDefault(html, at, fail) {
  const icon = (n) => { if (!ICONS[n] || n === '_') { fail(`${at}: no icon "${n}" (default-ui/icons/icons.json: ${Object.keys(ICONS).slice(1).join(' ')})`); return ''; } return `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`; };
  const field = (a, inner) => {
    const [, cond, text] = (a.error || '').match(/^([^:]+):\s*(.+)$/) || [];
    if (a.error && !cond) fail(`${at}: error="<condition>: <message>", e.g. error="view=error: Chọn một lý do"`);
    return `<div class="ui-field"${cond ? ` data-invalid-if="${esc(cond)}"` : ''}><span class="ui-label${a.required ? ' is-req' : ''}" id="${a.key}-l">${esc(a.label)}${a.optional ? ' <span class="ui-muted">(không bắt buộc)</span>' : ''}</span>${inner}${a.help ? `<span class="ui-help">${esc(a.help)}</span>` : ''}${cond ? `<span class="ui-error" role="alert"${a.state ? ` data-state="${esc(a.state)}"` : ''} data-show-if="${esc(cond)}">${esc(text)}</span>` : ''}</div>`;
  };
  const options = (a) => (a.options || '').split('|').map((x) => x.trim()).filter(Boolean).map((x) => {
    if (x.startsWith('#')) return { group: x.slice(1).trim() };
    const [, id, rest] = x.match(/^([a-z0-9][a-z0-9_-]*):\s+(.+)$/) || [null, null, x], [text, more] = rest.split(/\s*\/\/\s*/);
    return { id: id || idOf(text), text, more };
  });
  const trigger = (a, shown, kind) => `<button type="button" class="ui-select" aria-haspopup="listbox" aria-labelledby="${a.key}-l" data-set="${a.key}_open=!" data-on-if="${a.key}_open=1"${a.disabled ? ' disabled' : ''}><span class="ui-select-value">${shown}</span>${icon(kind)}</button>`;
  const line = (o) => `<span class="ui-row-main"><span>${esc(o.text)}</span>${o.more ? `<span class="ui-muted ui-small">${esc(o.more)}</span>` : ''}</span>`;
  const make = {
    select(a, name) {
      const list = options(a), real = list.filter((o) => o.id), multi = name === 'multiselect', find = name === 'combobox', k = a.key;
      if (!real.length) fail(`${at}: ${name} ${k}: options="A|B|C"`);
      const twice = real.map((o) => o.id).find((x, i, all) => all.indexOf(x) !== i); if (twice) fail(`${at}: ${name} ${k}: two options are "${twice}"; write "id: Label"`);
      const none = multi ? real.map((o) => `${k}_${o.id}=`).join(',') : `${k}=`;
      const shown = `<span class="ui-muted" data-show-if="${none}">${esc(a.placeholder || 'Chọn')}</span>` + real.map((o) => `<span${multi ? ' class="ui-tag"' : ''} data-show-if="${multi ? `${k}_${o.id}=1` : `${k}=${o.id}`}">${esc(o.text)}</span>`).join('');
      const opts = list.map((o) => (o.group ? `<div class="ui-pop-group">${esc(o.group)}</div>` : multi
        ? `<button type="button" class="ui-opt ui-check" role="option" data-set="${k}_${o.id}=!" data-on-if="${k}_${o.id}=1">${line(o)}</button>`
        : `<button type="button" class="ui-opt" role="option" data-set="${k}=${o.id};${k}_open=${find ? `;${k}_q=` : ''}" data-on-if="${k}=${o.id}">${line(o)}${icon('check')}</button>`)).join('');
      const search = find ? `<div class="ui-pop-search">${icon('search')}<input class="ui-input" data-capture="${k}_q" aria-label="Tìm trong ${esc(a.label)}" placeholder="Tìm"></div>` : '';
      const empty = find ? '<div class="ui-pop-empty" data-none>Không có mục nào khớp</div>' : '';
      return field(a, `<div class="ui-anchor">${trigger(a, shown, find ? 'chevrons-up-down' : 'chevron-down')}<div class="ui-pop" data-pop="${k}_open">${search}<div class="ui-pop-list" role="listbox"${multi ? ' aria-multiselectable="true"' : ''} aria-labelledby="${k}-l"${find ? ` data-filter="${k}_q"` : ''}${real.length > 5 ? ' data-alike' : ''}>${opts}${empty}</div></div></div>`);
    },
    date(a) {
      const [, y, m] = (a.month || '').match(/^(\d{4})-(\d{2})$/) || [];
      if (!y) { fail(`${at}: date ${a.key}: month=YYYY-MM (the prototype has no clock)`); return ''; }
      const k = a.key, two = (n) => String(n).padStart(2, '0'), last = (a.to || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (a.to && !last) fail(`${at}: date ${k}: to=YYYY-MM-DD`);
      const span = last ? (+last[1] - y) * 12 + (+last[2] - m) : 0;
      if (span < 0 || span > 5) { fail(`${at}: date ${k}: to= is at most 5 months after month=`); return ''; }
      let shown = `<span class="ui-muted" data-show-if="${k}=">dd/mm/yyyy</span>`, body = '';
      for (let i = 0; i <= span; i++) { // one drawn month per month of the range; the arrows move between them
        const first = new Date(Date.UTC(+y, m - 1 + i, 1)), Y = first.getUTCFullYear(), M = first.getUTCMonth() + 1, lead = (first.getUTCDay() + 6) % 7;
        const days = Array.from({ length: new Date(Date.UTC(Y, M, 0)).getUTCDate() }, (_, d) => d + 1), id = (d) => (i ? `${Y}-${two(M)}-${two(d)}` : d);
        const on = (d) => !(!i && a.from && d < +a.from) && !(last && i === span && d > +last[3]);
        shown += days.filter(on).map((d) => `<span data-show-if="${k}=${id(d)}">${two(d)}/${two(M)}/${Y}</span>`).join('');
        const arrow = (text, name, to, ok) => `<button type="button" class="ui-btn ui-btn--quiet ui-btn--icon" aria-label="${text}"${!span ? ' data-static' : ok ? ` data-set="${k}_m=${to || ''}"` : ' disabled'}>${icon(name)}</button>`;
        body += `<div${span ? ` data-show-if="${k}_m=${i || ''}"` : ''}><div class="ui-cal-head">${arrow('Tháng trước', 'chevron-left', i - 1, i > 0)}<strong>Tháng ${M}, ${Y}</strong>${arrow('Tháng sau', 'chevron-right', i + 1, i < span)}</div><div class="ui-cal" data-alike>${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => `<span class="ui-cal-name">${d}</span>`).join('')}${days.map((d) => `<button type="button" class="ui-day${!i && +a.today === d ? ' is-today' : ''}"${d === 1 && lead ? ` style="grid-column:${lead + 1}"` : ''} aria-label="${d}/${M}/${Y}"${on(d) ? ` data-set="${k}=${id(d)};${k}_open=" data-on-if="${k}=${id(d)}"` : ' disabled'}>${d}</button>`).join('')}</div></div>`;
      }
      return field(a, `<div class="ui-anchor">${trigger(a, shown, 'calendar').replace('listbox', 'dialog')}<div class="ui-pop ui-pop--cal" data-pop="${k}_open" role="dialog" aria-labelledby="${k}-l">${body}</div></div>`);
    },
    menu(a) {
      const cls = `ui-btn${a.primary ? ' ui-btn--primary' : a.quiet || a.icon ? ' ui-btn--quiet' : ''}${a.icon ? ' ui-btn--icon' : ''}`;
      return `<div class="ui-anchor ui-anchor--fit"><button type="button" class="${cls}" aria-haspopup="menu"${a.icon ? ` aria-label="${esc(a.label)}"` : ''} data-set="${a.key}=!" data-on-if="${a.key}=1">${a.icon ? icon(a.icon) : esc(a.label) + icon('chevron-down')}</button>${list(a)}</div>`;
    },
    split(a) {
      const main = act(a.do || '', ''), cls = `ui-btn${a.plain ? '' : ' ui-btn--primary'}`;
      return `<div class="ui-anchor ui-anchor--fit ui-split"><button type="button" class="${cls}" ${main}>${esc(a.label)}</button><button type="button" class="${cls} ui-btn--icon" aria-haspopup="menu" aria-label="Cách khác để ${esc(a.label.toLowerCase())}" data-set="${a.key}=!" data-on-if="${a.key}=1">${icon('chevron-down')}</button>${list(a)}</div>`;
    },
  };
  make.combobox = make.multiselect = make.select;
  const act = (s, close) => { const go = s.match(/^>\s*([a-z0-9-]+)$/), set = s.match(/^=\s*(.+)$/); if (s && !go && !set) fail(`${at}: "${s}": write "> place" or "= key=value"`); const all = [close, set?.[1]].filter(Boolean).join(';'); return `${go ? `data-go="${go[1]}"` : ''}${all ? ` data-set="${esc(all)}"` : ''}`.trim() || 'data-static'; };
  const list = (a) => `<div class="ui-pop ui-pop--menu" role="menu" data-pop="${a.key}">${(a.items || '').split('|').map((x) => x.trim()).filter(Boolean).map((x) => {
    if (/^-+$/.test(x)) return '<div class="ui-pop-sep" role="separator"></div>';
    const m = x.match(/^(!)?\s*(?:\[([\w-]+)\])?\s*([^>=]+?)\s*([>=].*)?$/); if (!m) { fail(`${at}: menu item "${x}"`); return ''; }
    return `<button type="button" class="ui-opt${m[1] ? ' ui-opt--danger' : ''}" role="menuitem" ${act(m[4] || '', `${a.key}=`)}>${m[2] ? icon(m[2]) : ''}<span class="ui-row-main">${esc(m[3])}</span></button>`;
  }).join('')}</div>`;
  return html.replace(/\{\{icon:([\w-]+)\}\}/g, (_, n) => icon(n)).replace(/\{\{(select|combobox|multiselect|date|menu|split)\s+((?:[^"}]|"[^"]*")*)\}\}/g, (_, name, s) => {
    const a = {};
    for (const [, k, q, b] of s.matchAll(/([a-z]+)(?:=(?:"([^"]*)"|([^\s"]+)))?/g)) a[k] = q ?? b ?? true;
    for (const k of Object.keys(a)) if (!ALLOWED[name].includes(k)) fail(`${at}: {{${name}}} has no "${k}" (${ALLOWED[name].join(' ')})`);
    if (!/^[a-z][a-z0-9_]*$/i.test(a.key || '') || typeof a.label !== 'string') { fail(`${at}: {{${name}}} needs key=<letters, digits> and label="…"`); return ''; }
    return make[name](a, name);
  });
}
