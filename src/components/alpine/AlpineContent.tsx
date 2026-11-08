import Link from "next/link";
import { WORK_ENTRIES } from "@/data/work";
import { SITE } from "@/data/site";
import { STACK } from "@/data/stack";
import { CASE_STUDIES } from "@/data/experience";
import { getAllNotesWithReadingTime } from "@/lib/notes";
import { ProjectImage } from "@/components/work/ProjectImage";
import styles from "./Alpine.module.css";

export function AlpineContent() {
  const work = WORK_ENTRIES.filter(entry => entry.kind === "work");
  const projects = WORK_ENTRIES.filter(entry => entry.kind === "project");
  const notes = getAllNotesWithReadingTime().slice(0, 3);
  return (
    <>
      <section id="index" tabIndex={-1} className={styles.work} aria-labelledby="work-heading">
        <div className={styles.sectionTop}><span>01 / Selected work</span><span>2023 — Now</span></div>
        <div className={styles.sectionIntro}>
          <h2 id="work-heading" data-reveal>Ideas, out<br />in the world<span>.</span></h2>
          <p>Apps, tools, and the systems behind them.<br />A few things I&apos;ve helped bring to life.</p>
        </div>
        <div className={styles.workList}>
          {work.map((entry, i) => (
            <article key={entry.slug} className={styles.workCard} style={{ "--card-order": i } as React.CSSProperties}>
              <div className={styles.workCopy}>
                <span className={styles.workNumber}>0{i + 1} / {entry.period}</span>
                <h3><Link href={`/work/${entry.slug}`}>{entry.name}</Link></h3>
                <p>{entry.summary}</p>
                <div className={styles.tags}>{entry.tags.slice(0, 3).map(tag => <span key={tag}>{tag}</span>)}</div>
                <Link className={styles.textLink} href={`/work/${entry.slug}`}>Explore the project <span aria-hidden="true">↗</span></Link>
              </div>
              <Link className={styles.workImage} data-project={entry.slug} href={`/work/${entry.slug}`} aria-label={`View ${entry.name} case study`}>
                {entry.image && <ProjectImage image={entry.image} sizes="(min-width: 900px) 58vw, 90vw" />}
                <span className={styles.imageCaption}>{entry.discipline}<span aria-hidden="true">↗</span></span>
              </Link>
            </article>
          ))}
        </div>
      </section>
      <section id="selected" className={styles.experiments} aria-labelledby="experiments-heading">
        <div className={styles.sectionTop}><span>02 / Off the clock</span><span>Built out of curiosity</span></div>
        <div className={styles.sectionIntro}><h2 id="experiments-heading" data-reveal>Side trails<span>.</span></h2><p>Small experiments.<br />Occasionally useful detours.</p></div>
        <div className={styles.projectGrid}>
          {projects.map(entry => <article className={styles.sideProject} key={entry.slug}>
            <Link className={styles.sideImage} href={`/work/${entry.slug}`} aria-label={`View ${entry.name}`}>
              {entry.image && <ProjectImage image={entry.image} sizes="(min-width: 800px) 30vw, 90vw" />}
              <span aria-hidden="true">↗</span>
            </Link>
            <div className={styles.sideTitle}><h3><Link href={`/work/${entry.slug}`}>{entry.name}</Link></h3><span>{entry.period}</span></div>
            <p>{entry.summary}</p>
          </article>)}
        </div>
      </section>
      <section id="about" className={styles.about} aria-labelledby="about-heading">
        <div className={styles.sectionTop}><span>03 / The person behind the work</span><span>Always learning</span></div>
        <div className={styles.aboutGrid}>
          <div><h2 id="about-heading" data-reveal>Curiosity<br />comes first<span>.</span></h2><p className={styles.personal}>On a screen, or somewhere<br />up a snow-covered mountain.</p></div>
          <div className={styles.bio}>{SITE.about.map(p => <p key={p}>{p}</p>)}<div className={styles.now}><span /> <p><small>Currently building</small>{SITE.now}</p></div></div>
        </div>
        <div className={styles.details}>
          <div><h3>The path so far</h3><ol>{CASE_STUDIES.map(entry => <li key={entry.name}><span>{entry.name}</span><span>{entry.period}</span></li>)}</ol></div>
          <div><h3>Tools I work with</h3><dl>{STACK.map(group => <div key={group.group}><dt>{group.group}</dt><dd>{group.items.map(item => item.name).join(" / ")}</dd></div>)}</dl></div>
        </div>
      </section>
      <section id="notes" className={styles.notes} aria-labelledby="notes-heading">
        <div className={styles.sectionTop}><span>04 / Field notes</span><Link href="/notes">All notes ↗</Link></div>
        <div className={styles.notesGrid}><h2 id="notes-heading" data-reveal>Things worth<br />keeping<span>.</span></h2><div>{notes.map(note => <Link key={note.slug} className={styles.note} href={`/notes/${note.slug}`}><span>{note.tags[0] ?? "note"} / {note.read} read</span><h3>{note.title}<span aria-hidden="true">↗</span></h3><p>{note.summary}</p></Link>)}</div></div>
      </section>
      <section id="contact" className={styles.contact} aria-labelledby="contact-heading">
        <div className={styles.contactContent}><p className={styles.contactLabel}>05 / A good place to begin</p><h2 id="contact-heading" data-reveal>Let&apos;s make<br />something useful<span>.</span></h2><a className={styles.contactLink} href={`mailto:${SITE.email}`}>Start a conversation <span aria-hidden="true">↗</span></a><nav className={styles.socials} aria-label="Elsewhere"><a href={SITE.github} target="_blank" rel="noreferrer">GitHub ↗</a><a href={SITE.linkedin} target="_blank" rel="noreferrer">LinkedIn ↗</a></nav></div>
        <div className={styles.meadowFallback} aria-hidden="true" />
        <footer className={styles.footer}><span>© {new Date().getFullYear()} {SITE.name}</span><a href="/alpine/ATTRIBUTION.txt" target="_blank" rel="noreferrer">Scene credits</a><a href="#top">Back to the top ↑</a></footer>
      </section>
    </>
  );
}
