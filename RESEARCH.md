# Data research rules (read SPEC.md first)
This data is used to cut and bolt real ammonia pipe. A blank is fine. A wrong number is not.

Where values may come from
- Published pages you actually opened. `curl` works for www.engineeringtoolbox.com, en.wikipedia.org, webbook.nist.gov, github/raw.githubusercontent, pypi, and files on *.amazonaws.com / *.googleapis.com
  (manufacturer spec sheets on those, e.g. https://s3.amazonaws.com/fam.s3.2/damprod/Original/10138/Anvil_International_0810500207_Specification_Sheet.pdf). Other hosts are refused: do not test or work around them.
  Already downloaded: /tmp/claude-0/s/098160206037/scratchpad/web/*.html (its links list more engineeringtoolbox pages).
- WebSearch (mode "standard"; "extended" only when thin). Search extracts count as evidence only when the result text itself shows the row and value. The search summary may merely echo numbers you put in the query: never put expected values in a query, and never count an echo.
- Quetzal CSVs: /tmp/claude-0/s/098160206037/scratchpad/src/quetzal/repo/tablez (GitHub EdgarJRobles/quetzal, commit f875515, mm). Hobby CAD data with KNOWN errors (SW couplings are a copy of the SW elbow; NPS 24 Sch 140 wall is a typo; 1/2 LR elbow radius looks wrong). Usable as a second witness, never as the only one.
- NEVER your own memory. If memory says a source is wrong, leave the cell null and write the disagreement in `gaps`.

Two witnesses = independent publishers that agree within print rounding (0.03 in for fitting centre-to-end mm vs inch conversion, 0.01 in for flange drilling). Two pages of the same site = one witness.
A table is "two-source" only if EVERY non-null cell has two witnesses. Split a table, or put weaker cells in their own "one-source" table with a clear note. Disagreement = null + gap.
Beware edition changes (B16.9 small sizes changed; B16.5 thicknesses may be printed with or without raised face; stud length vs machine bolt length). Say which edition/convention in `note`.
Store inches as the standard prints them (0.88 stays 0.88).

Deliver
1. app/data/<id>.js in the SPEC shape (sizes limited to the NPS keys in SPEC; no copper, no metric-only standards). Text for the user is plain trade English. `url` for each source.
2. tools/evidence/<id>.json : [{table,row,key,value,seen:[{src:"sourceKey",url,printed:"exact text",unit:"in|mm|..."}]}], one per non-null cell, written by the same script that builds the data so they cannot drift.
3. `node -e "import('/home/user/frostline/app/data/<id>.js')"` must work. Touch no other files. Keep scripts in /tmp/claude-0/s/098160206037/scratchpad/<id>/, make them finish within a minute, and run Python that reads downloads with -I.
Report under 200 words: tables and sizes filled, two-source vs one-source count, disagreements, what is blank.
