import React from 'react'

/**
 * 空态：列表区没内容时统一走这里。
 *
 * 只有一行字的时候，和上面密密麻麻的工具栏落差太大，也看不出「接下来该做什么」，
 * 所以配一张线条图（卡片 + 虚线圆 + 加号）和两级文字：主因 + 下一步。
 *
 * 放在独立模块里是因为主面板和装备反查浮层都要用——各写一份迟早会长歪
 * （反查那边之前就是 `<div class="rmp-empty">…<br/>…</div>`，没有图、也没有统一的间距）。
 */
export function EmptyState({ title, hint }) {
  return (
    <div className="rmp-empty">
      <svg className="rmp-emptyart" viewBox="0 0 72 72" aria-hidden="true">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="14" y="16" width="44" height="40" rx="6" opacity=".6" />
          <path d="M14 26h44" opacity=".45" />
          <path d="M22 34h20M22 41h14" opacity=".38" />
          <circle cx="46" cy="46" r="7" strokeDasharray="3 3" opacity=".62" />
          <path d="M46 43v6M43 46h6" opacity=".55" />
        </g>
      </svg>
      <div className="rmp-emptytitle">{title}</div>
      {hint ? <div className="rmp-emptyhint">{hint}</div> : null}
    </div>
  )
}
