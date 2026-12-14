// Genera el libro de demostración: fragmentos de «Alice's Adventures in Wonderland»
// (Lewis Carroll, 1865), obra de dominio público. La portada y la nota son propias.
import { writeFile } from "node:fs/promises";
import JSZip from "jszip";

const page = (title, body) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
<head><title>${title}</title><link rel="stylesheet" type="text/css" href="../styles/book.css"/></head>
<body>
${body}
</body>
</html>`;

const files = {
  "META-INF/container.xml": `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`,

  "EPUB/package.opf": `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="en">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:5f0c1c52-7a5e-4d0b-9a35-0c6f1d3b8a11</dc:identifier>
    <dc:title>Alice’s Adventures in Wonderland</dc:title>
    <dc:creator>Lewis Carroll</dc:creator>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">2026-12-13T00:00:00Z</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="cover" href="images/cover.svg" media-type="image/svg+xml" properties="cover-image"/>
    <item id="css" href="styles/book.css" media-type="text/css"/>
    <item id="c1" href="text/chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="text/chapter2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>`,

  "EPUB/nav.xhtml": `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
<head><title>Contents</title></head>
<body><nav epub:type="toc"><h1>Contents</h1><ol>
<li><a href="text/chapter1.xhtml">Down the Rabbit-Hole</a></li>
<li><a href="text/chapter2.xhtml">The Pool of Tears</a></li>
</ol></nav></body></html>`,

  "EPUB/styles/book.css": `body { font-family: Georgia, serif; line-height: 1.6; margin: 5% 8%; }
h1 { text-align: center; font-weight: normal; margin: 2em 0 1.5em; }
h1 small { display: block; font-size: 0.5em; letter-spacing: 0.15em; text-transform: uppercase; }
p { margin: 0; text-indent: 1.5em; text-align: justify; }
p.first { text-indent: 0; }
p.first::first-letter { font-size: 3em; float: left; line-height: 0.85; padding-right: 0.08em; }
figure { margin: 2em auto; text-align: center; }
figure img { width: 45%; max-width: 260px; }
aside { margin-top: 3em; border-top: 1px solid currentColor; padding-top: 1em; font-size: 0.85em; }
aside p { text-indent: 0; }`,

  "EPUB/images/cover.svg": `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" width="600" height="900">
<rect width="600" height="900" fill="#1f3a3d"/>
<g fill="none" stroke="#e9dfc7" stroke-width="3">
<ellipse cx="300" cy="460" rx="210" ry="78"/><ellipse cx="300" cy="500" rx="165" ry="60"/>
<ellipse cx="300" cy="536" rx="122" ry="44"/><ellipse cx="300" cy="568" rx="82" ry="29"/></g>
<ellipse cx="300" cy="594" rx="46" ry="16" fill="#e9dfc7"/>
<g fill="#e9dfc7" font-family="Georgia, serif" text-anchor="middle">
<text x="300" y="190" font-size="92">Alice</text><text x="300" y="250" font-size="30">in Wonderland</text>
<text x="300" y="800" font-size="28">Lewis Carroll</text></g></svg>`,

  "EPUB/text/chapter1.xhtml": page("Down the Rabbit-Hole", `<section epub:type="chapter">
<h1><small>Chapter I</small> Down the Rabbit-Hole</h1>
<p class="first">Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, “and what is the use of a book,” thought Alice “without pictures or conversations?”</p>
<p>So she was considering in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid), whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies, when suddenly a White Rabbit with pink eyes ran close by her.</p>
<p>There was nothing so <em>very</em> remarkable in that; nor did Alice think it so <em>very</em> much out of the way to hear the Rabbit say to itself, “Oh dear! Oh dear! I shall be late!” But when the Rabbit actually <em>took a watch out of its waistcoat-pocket</em>,<a href="#note1" id="ref1" epub:type="noteref"><sup>1</sup></a> and looked at it, and then hurried on, Alice started to her feet.</p>
<figure><img src="../images/cover.svg" alt="A rabbit-hole"/><figcaption>The rabbit-hole went straight on like a tunnel.</figcaption></figure>
<p>In another moment down went Alice after it, never once considering how in the world she was to get out again.</p>
<p>The rabbit-hole went straight on like a tunnel for some way, and then dipped suddenly down, so suddenly that Alice had not a moment to think about stopping herself before she found herself falling down a very deep well.</p>
<p>Either the well was very deep, or she fell very slowly, for she had plenty of time as she went down to look about her and to wonder what was going to happen next.</p>
<aside id="note1" epub:type="footnote"><p><a href="#ref1">1</a>. A waistcoat is a short garment without sleeves.</p></aside>
</section>`),

  "EPUB/text/chapter2.xhtml": page("The Pool of Tears", `<section epub:type="chapter">
<h1><small>Chapter II</small> The Pool of Tears</h1>
<p class="first">“Curiouser and curiouser!” cried Alice (she was so much surprised, that for the moment she quite forgot how to speak good English); “now I’m opening out like the largest telescope that ever was! Good-bye, feet!”</p>
<p>Just then her head struck against the roof of the hall: in fact she was now <strong>more than nine feet high</strong>, and she at once took up the little golden key and hurried off to the garden door.</p>
<p>Poor Alice! It was as much as she could do, lying down on one side, to look through into the garden with one eye; but to get through was more hopeless than ever: she sat down and began to cry again.</p>
<p>“You ought to be ashamed of yourself,” said Alice, “a great girl like you,” (she might well say this), “to go on crying in this way! Stop this moment, I tell you!” But she went on all the same, shedding gallons of tears, until there was a large pool all round her.</p>
<p>You can go back to <a href="chapter1.xhtml#ref1">the rabbit’s watch</a> in the previous chapter.</p>
</section>`),
};

const zip = new JSZip();
const date = new Date("2026-12-13T00:00:00Z");
zip.file("mimetype", "application/epub+zip", { compression: "STORE", date });
for (const [name, content] of Object.entries(files)) zip.file(name, content, { createFolders: false, date });
const out = new URL("../apps/web/public/demo/alice.epub", import.meta.url);
await writeFile(out, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log("Libro de demostración creado.");
