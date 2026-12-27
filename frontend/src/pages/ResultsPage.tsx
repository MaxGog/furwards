import { useEffect, useState } from 'react'
import { getActiveSeason } from '../services/season-service'
import { getPublicResults, isResultsPublished } from '../services/results-service'
import type { Season } from '../types'
import './ResultsPage.css'
export function ResultsPage() {
 const [state,setState]=useState<{season:Season|null;results:any[];published:boolean;error:string}>({season:null,results:[],published:false,error:''})
 useEffect(()=>{let alive=true; (async()=>{try{const season=await getActiveSeason();const published=await isResultsPublished(season.id);const results=published?await getPublicResults(season.id):[];if(alive)setState({season,results,published,error:''})}catch(e){if(alive)setState(s=>({...s,error:e instanceof Error?e.message:'Ошибка загрузки'}))}})();return()=>{alive=false}},[])
 const {season,results,published,error}=state
 if(error)return <section className="page-state"><h1>Не удалось загрузить результаты</h1><p>{error}</p></section>
 if(!season)return <div className="page-state"><span className="spinner"/>Загружаем результаты…</div>
 const names=new Map(season.categories.flatMap(c=>c.nominees.map(n=>[n.id,n.name] as const)))
 return <section className="section results-page"><span className="eyebrow">FURWARDS · {season.year}</span><h1>Результаты<br/><em>голосования.</em></h1><p className="results-intro">{season.description}</p>{!published?<div className="results-locked"><span className="lock-symbol">◌</span><h2>Результаты ещё не опубликованы</h2><p>Организаторы откроют результаты после завершения голосования.</p></div>:<div className="results-grid">{season.categories.map(category=>{const rows=results.filter(r=>r.category_id===category.id).sort((a,b)=>Number(b.vote_count)-Number(a.vote_count));const total=rows.reduce((sum,r)=>sum+Number(r.vote_count),0);return <article className="result-card" key={category.id}><h2>{category.title}</h2>{rows.length?<ol>{rows.map((row,index)=><li key={row.nominee_id} className={index===0?'winner':''}><div className="result-line"><span>{index+1}. {names.get(row.nominee_id)||'Участник'}</span><strong>{Number(row.vote_count).toLocaleString('ru')}</strong></div><div className="result-track"><span style={{width:`${total?Number(row.vote_count)/total*100:0}%`}}/></div></li>)}</ol>:<p>Пока нет голосов.</p>}</article>})}</div>}</section>
}
