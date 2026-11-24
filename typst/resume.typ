// ATS-friendly single-column resume rendered from resume.yaml.
//
// Build (from the repo root):
//   typst compile --root . --font-path fonts typst/resume.typ assets/aram-mirzadeh-resume.pdf
// Tailored version (PDF-only), using an alternate data file under the root:
//   typst compile --root . --font-path fonts --input data=/resume.acme.yaml typst/resume.typ out.pdf

#let data = yaml(sys.inputs.at("data", default: "/resume.yaml"))

#let accent = rgb("#2b4c7e")
#let muted = rgb("#555555")

#set document(title: data.name + " - Resume", author: data.name)
#set page(paper: "us-letter", margin: (x: 0.7in, y: 0.6in))
#set text(font: "Lato", size: 10pt, lang: "en", ligatures: false, tracking: 0.15pt)
#set smartquote(enabled: false)
#set par(justify: false, leading: 0.72em, spacing: 0.9em)
#set list(indent: 0.4em, body-indent: 0.6em, spacing: 0.75em)
#show link: set text(fill: accent)

/// Section heading with a rule underneath; sticky so it never strands at a page bottom.
#let section(title) = block(sticky: true, above: 1.1em, below: 0.7em, {
  text(size: 11.5pt, weight: "bold", fill: accent, upper(title))
  v(-0.6em)
  line(length: 100%, stroke: 0.6pt + accent)
})

/// One role line: bold title on the left, dates right-aligned.
#let role-line(role) = {
  text(weight: "bold", role.title)
  h(1fr)
  text(fill: muted, role.start + " - " + role.end)
  linebreak()
}

/// Company line: bold name, optional qualifier, and location.
#let company-line(job) = {
  text(size: 10.5pt, weight: "bold", job.company)
  if "extended" in job { " " + job.extended }
  text(fill: muted, " - " + job.location)
  linebreak()
}

// Header
#align(center)[
  #block(below: 0.7em, text(size: 22pt, weight: "bold", data.name))
  #block(below: 0.9em, text(size: 12pt, weight: "bold", fill: accent, data.headline))
  #text(size: 9.5pt)[
    #link("mailto:" + data.contact.email)[#data.contact.email]
    #h(0.4em) | #h(0.4em)
    #link(data.contact.website.url)[#data.contact.website.label]
    #h(0.4em) | #h(0.4em)
    #link(data.contact.linkedin.url)[#data.contact.linkedin.label]
    #h(0.4em) | #h(0.4em)
    #data.contact.location
  ]
]
#v(0.4em)

#section("Executive Summary")
#par(justify: true, data.executive_summary.text)

#section("Professional Experience")
#for job in data.experience {
  block(breakable: true, below: 1.4em)[
    #block(sticky: true, below: 0.65em, {
      company-line(job)
      for role in job.roles { role-line(role) }
    })
    #list(..job.bullets)
  ]
}

#section("Skills")
#for group in data.skills [
  *#group.category:* #group.items.join(", ") \
]

#if data.at("certifications", default: ()).len() > 0 {
  section("Certifications")
  for entry in data.certifications [
    #entry \
  ]
}

#section("Education")
#for entry in data.education [
  #entry \
]
