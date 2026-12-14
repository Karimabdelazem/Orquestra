'use client';
import {useLocale} from '@/lib/locale';
import type {ReactNode} from 'react';
import Link from 'next/link';
export function Logo(){const {t}=useLocale();return <span className="logo"><svg viewBox="0 0 38 38" width="35" height="35" aria-hidden="true"><path fill="#E07A3F" d="M3 23 17 5h10L13 23zM11 34 25 16h10L21 34z"/><path fill="#5A1F4F" d="m24 7 10 0-6 8H18zM3 25h10l-6 9H0z"/></svg><span>orquestra<span className="logo-dot">.</span></span></span>}
export function Badge({children,tone='neutral'}:{children:ReactNode;tone?:string}){const {t}=useLocale();return <span className={`badge ${tone}`}>{typeof children==='string'?t(children):children}</span>}
export function Panel({title,description,action,children}:{title?:string;description?:string;action?:ReactNode;children:ReactNode}){const {t}=useLocale();return <section className="panel">{title&&<header className="panel-head"><div><h2>{t(title)}</h2>{description&&<p>{t(description)}</p>}</div>{action}</header>}{children}</section>}
export function PageTitle({eyebrow,title,description,action}:{eyebrow:string;title:string;description:string;action?:ReactNode}){const {t}=useLocale();return <header className="page-heading"><div><div className="eyebrow">{t(eyebrow)}</div><h1>{t(title)}</h1><p>{t(description)}</p></div>{action}</header>}
export function Empty({children}:{children:ReactNode}){const {t}=useLocale();return <div className="empty">{children}</div>}
export function Field({label,children}:{label:string;children:ReactNode}){const {t}=useLocale();return <label className="field"><span>{t(label)}</span>{children}</label>}
export function Table({head,rows}:{head:string[];rows:ReactNode[][]}){const {t}=useLocale();return rows.length?<div className="table-scroll" tabIndex={0} role="region" aria-label={t("Data table")}><table><thead><tr>{head.map(x=><th key={x} scope="col">{t(x)}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{typeof v==='string'?t(v):v}</td>)}</tr>)}</tbody></table></div>:<Empty>{t("No records yet.")}</Empty>}
export function BrandLink(){const {t}=useLocale();return <Link href="/" aria-label={t("Orquestra home")}><Logo/></Link>}
