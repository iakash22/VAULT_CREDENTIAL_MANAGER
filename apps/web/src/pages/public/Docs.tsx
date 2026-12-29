import { useState } from "react";
import { Icon } from "../../components/ui/Icon";
import { Surface } from "../../components/ui/Surface";
import { Link } from "../../navigation/path";
import { ARTICLES, searchArticles, type Article } from "./docs/articles";
import { A, PublicTitle } from "./prose";

const GROUPS = ["Using Vault", "Running a server"] as const;

export function DocsPage({ article }: { article?: Article }) {
  return article ? <ArticlePage key={article.slug} article={article} /> : <DocsHome />;
}

function DocsHome() {
  const [query, setQuery] = useState("");
  const found = searchArticles(query);

  return (
    <>
      <PublicTitle title="Documentation">How to use Vault day to day, and how to run your own server.</PublicTitle>
      <label className="field flex max-w-xl items-center gap-3 !py-0">
        <Icon name="search" className="h-5 w-5 text-mute" />
        <span className="sr-only">Search the documentation</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the docs" autoComplete="off" className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-mute" />
      </label>
      <p role="status" className="sr-only">{query.trim() ? `${found.length} articles found` : ""}</p>
      {found.length > 0 ? (
        <div className="mt-8 grid items-start gap-4 lg:grid-cols-2">
          {GROUPS.map((group) => {
            const articles = found.filter((article) => article.group === group);
            return articles.length > 0 ? (
              <Surface key={group} label={group} className="p-3">
                <h2 className="px-3 pb-2 pt-3 text-xl font-semibold tracking-[-0.02em]">{group}</h2>
                <ul>
                  {articles.map((article) => (
                    <li key={article.slug}>
                      <Link href={`/docs/${article.slug}`} className="row !items-start !px-3 !py-3">
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{article.title}</span>
                          <span className="mt-0.5 block text-[15px] leading-6 text-mute">{article.summary}</span>
                        </span>
                        <Icon name="chevron" className="mt-1 h-4 w-4 text-faint" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Surface>
            ) : null;
          })}
        </div>
      ) : (
        <div className="mt-10 text-lg leading-8">
          <p>Nothing matches “{query}”.</p>
          <p className="text-fg/85">Try a shorter word, or <A href="/support">look at common problems</A>.</p>
        </div>
      )}
      <p className="mt-8 leading-7 text-fg/85">
        Looking for the encryption details? Read <A href="/how-it-works">How it works</A> and the <A href="/security">security model</A>.
      </p>
    </>
  );
}

function ArticleNav({ current }: { current: Article }) {
  return (
    <>
      {GROUPS.map((group) => (
        <div key={group} className="mb-4">
          <p className="px-3 pb-1 text-sm font-semibold">{group}</p>
          <ul>
            {ARTICLES.filter((article) => article.group === group).map((article) => (
              <li key={article.slug}>
                <Link
                  href={`/docs/${article.slug}`}
                  aria-current={article === current ? "page" : undefined}
                  className={`block rounded-xl px-3 py-2.5 text-[15px] transition-colors ${article === current ? "row-active font-medium text-fg" : "text-mute hover:bg-white/[0.07] hover:text-fg"}`}
                >
                  {article.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

function ArticlePage({ article }: { article: Article }) {
  const position = ARTICLES.indexOf(article);
  const previous = ARTICLES[position - 1];
  const next = ARTICLES[position + 1];
  const { Body } = article;

  return (
    <div className="grid grid-cols-1 items-start gap-4 pt-8 md:pt-12 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-6">
      <nav aria-label="Documentation" className="sticky top-28 hidden lg:block">
        <Surface className="p-3 pt-5">
          <ArticleNav current={article} />
        </Surface>
      </nav>
      <details className="glass rounded-panel lg:hidden">
        <summary className="cursor-pointer px-5 py-4 font-semibold">All articles</summary>
        <nav aria-label="All articles" className="px-3 pb-2">
          <ArticleNav current={article} />
        </nav>
      </details>
      <Surface className="min-w-0 p-5 md:p-10">
        <article>
          <p className="text-sm text-mute">
            <Link href="/docs" className="rounded py-1 hover:text-fg">Documentation</Link> / {article.group}
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-0.035em] md:text-5xl">{article.title}</h1>
          <p className="mt-3 text-lg leading-8 text-mute">{article.summary}</p>
          <nav aria-label="On this page" className="mb-10 mt-6 flex flex-wrap gap-2">
            {article.sections.map((item) => (
              <a key={item.id} href={`#${item.id}`} className="chip">{item.title}</a>
            ))}
          </nav>
          <Body />
        </article>
        <nav aria-label="Next and previous" className="mt-14 flex flex-wrap justify-between gap-3 border-t border-white/10 pt-6">
          {previous ? (
            <Link href={`/docs/${previous.slug}`} className="btn btn-glass">
              <Icon name="back" className="h-4 w-4" />
              {previous.title}
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={`/docs/${next.slug}`} className="btn btn-glass">
              {next.title}
              <Icon name="chevron" className="h-4 w-4" />
            </Link>
          ) : null}
        </nav>
      </Surface>
    </div>
  );
}
