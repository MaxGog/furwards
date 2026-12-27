import { Link } from 'react-router-dom'
import './NotFoundPage.css'
export function NotFoundPage(){return <section className="page-state"><span className="eyebrow">404 · NOT FOUND</span><h1>Такой страницы нет.</h1><p>Возможно, ссылка устарела или адрес указан неверно.</p><Link className="button button-primary" to="/">Вернуться на главную</Link></section>}
