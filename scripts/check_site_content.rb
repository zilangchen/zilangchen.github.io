#!/usr/bin/env ruby
# frozen_string_literal: true

require "cgi"
require "digest"
require "date"
require "open3"
require "tempfile"
require "uri"
require "json"
require "yaml"

ROOT = File.expand_path("..", __dir__)

def read_built(relative_path)
  path = File.join(ROOT, "_site", relative_path)
  abort("Missing built page: #{path}") unless File.file?(path)

  File.read(path, encoding: "UTF-8")
end

def assert(condition, message)
  abort("CHECK FAILED: #{message}") unless condition
end

home = read_built("index.html")
portfolio = read_built("portfolio/index.html")
cv = read_built("cv/index.html")
publications = read_built("publications/index.html")
photography = read_built("photography/index.html")
deformation_publication = read_built("publication/2026-05-31-deformation-reconstruction.html")
wine_publication = read_built("publication/2025-06-15-wine-quality-ensemble.html")
deformation_portfolio = read_built("portfolio/deformation-reconstruction.html")
kv_cache_portfolio = read_built("portfolio/kv-cache-quantization.html")
exo_portfolio = read_built("portfolio/climbing-hand-exo.html")
smart_home_portfolio = read_built("portfolio/smart-home-terminal.html")
wine_portfolio = read_built("portfolio/wine-quality-analysis.html")
ball_robot_portfolio = read_built("portfolio/ball-picking-robot.html")
angkor_portfolio = read_built("portfolio/angkor-bloom.html")
water_robot_portfolio = read_built("portfolio/water-surface-robot.html")
not_found = read_built("404.html")
sitemap = read_built("sitemap.xml")
photo_data = JSON.parse(File.read(File.join(ROOT, '_data/photography.json')))
photo_albums = photo_data.fetch('albums')
photo_album_paths = photo_albums.map { |album| "/photography/#{album.fetch('year') == 'undated' ? 'more-moments' : album.fetch('year')}/" }
photo_album_html = photo_album_paths.map { |path| read_built("#{path.sub(%r{^/}, '')}index.html") }

# Only the approved status fields may enter the public project record.
grasp_route = "/grasp-tactile-manipulation/"
grasp_page = read_built("#{grasp_route[1..-1]}index.html")
grasp_record = { "key" => "grasp", "title" => "Tactile Manipulation", "affiliation" => "Penn GRASP Lab", "status" => "Ongoing" }
project_sites = YAML.safe_load(File.read(File.join(ROOT, "_data/project_sites.yml")), permitted_classes: [Date, Time])
assert(project_sites.select { |project| project["key"] == "grasp" } == [grasp_record],
       "the public status record must contain exactly the approved fields")
grasp_line = grasp_record.values_at("title", "affiliation", "status").join(" · ")
grasp_plain = %{<p class="project-status">#{grasp_line}</p>}
grasp_title, grasp_lab, grasp_status = grasp_record.values_at("title", "affiliation", "status")
grasp_link_open = %{<a href="#{grasp_route}">}
penn_mark = '<img class="school-mark school-mark--penn" src="/images/penn-shield.png" alt="University of Pennsylvania" title="University of Pennsylvania" />'
grasp_label = %Q(<span>#{grasp_title} · #{grasp_lab}</span><span aria-hidden="true">→</span></a>)
grasp_card_link = grasp_link_open + penn_mark + grasp_label
home_grasp_link = grasp_link_open + grasp_label
assert(home.include?("#{grasp_link_open}#{grasp_title}</a>"),
       "the current project must be reachable from Research Interests")
[[home, "h3", home_grasp_link], [portfolio, "h2", grasp_card_link]].each do |html, level, expected|
  card = html[%r{<article class="[^"]*project-title-card[^"]*"[^>]*>(.*?)</article>}m, 1]
  assert(card && card.strip.match?(%r{\A<#{level}>#{Regexp.escape(expected)}\s*</#{level}>\z}) && html.scan(expected).length == 1,
         "only the Portfolio card should have a Penn shield beside the project heading")
end
assert(cv.scan(grasp_plain).length == 1, "the CV must retain its single project status line")
# Allow precisely the two official theme variants. All project media remain private.
grasp_marks = {
  "light" => ["penn-grasp.png", "22ebff21b950bc7c207c4600e1ca4d6b2f707976d0ce5cf1eba361419215d192"],
  "dark" => ["penn-grasp-dark.png", "98b684e954376fb9a3ae559fb329f432bb16db2d26dd121384130e46b220c460"]
}
status_only = grasp_page.dup
grasp_marks.each do |theme, (name, checksum)|
  src = "/images/institutions/#{name}"
  tag = %Q(<img class="grasp-mark grasp-mark--#{theme}" src="#{src}" alt="Penn Engineering and GRASP Laboratory" width="1000" height="237">)
  assert(Digest::SHA256.file(File.join(ROOT, "_site", src)).hexdigest == checksum, "unexpected GRASP branding asset")
  assert(status_only.sub!(tag, ""), "missing approved #{theme} Penn–GRASP mark")
end
grasp_main = status_only[%r{<main\b[^>]*>(.*?)</main>}m, 1]
grasp_main_text = grasp_main && CGI.unescapeHTML(grasp_main.gsub(/<[^>]+>/, " ")).split.join(" ")
assert(grasp_main_text == ["← Back to Portfolio", grasp_title, grasp_lab, "·", grasp_status].join(" "),
       "unexpected public text on the project status page")
grasp_detail = %r{<article id="overview" class="research-project">\s*<header class="grasp-status">\s*<h1 class="project-status">#{grasp_title}</h1>\s*<p>#{grasp_lab} <span aria-hidden="true">·</span> #{grasp_status}</p>\s*</header>\s*</article>}
assert(status_only.match?(grasp_detail) && status_only.scan(/<h1\b/).length == 1 &&
       !status_only.match?(%r{<(?:img|picture|video|audio|source|iframe|object|embed|canvas)\b|http-equiv=["']refresh}i),
       "only the title, lab, status and approved lab mark may be shown, without project media or redirects")
assert(grasp_page.include?('id="site-nav"') &&
       grasp_page.match?(%r{<a class="page__back-link" href="/portfolio/">.*?Back to Portfolio</a>}m),
       "the status page must use the site navigation and link back to Portfolio")

# Scan every generated page, including content outside the homepage and CV.
grasp_link_counts = { "index.html" => 2, "portfolio/index.html" => 1 }
us_phone = /(?<![[:alnum:]_])(?:\+?1[-.\p{Zs}]?)?(?:\([2-9]\d{2}\)|[2-9]\d{2})[-.\p{Zs}]?[2-9]\d{2}[-.\p{Zs}]?\d{4}(?![[:alnum:]_])/
Dir.glob(File.join(ROOT, "_site", "**", "*.{html,xml,json,txt}")).each do |path|
  content = CGI.unescapeHTML(File.read(path, encoding: "UTF-8")).gsub(/&nbsp;/i, " ").tr("‐‑–", "---")
  public_links = content.scan(%r{<(?:a|img|video|source|iframe|object|embed)\b[^>]*>}i)
  status_links = public_links.select { |tag| tag.downcase.include?(grasp_route.delete("/")) }
  public_path = path.delete_prefix(File.join(ROOT, "_site/"))
  expected_links = Array.new(grasp_link_counts.fetch(public_path, 0), grasp_link_open)
  assert(status_links == expected_links, "unexpected link to the status page in #{public_path}")
  visible = content.gsub(%r{</?(?:span|b|strong|em|i|wbr)\b[^>]*>}i, "")
  assert(!us_phone.match?(content) && !us_phone.match?(visible),
         "US phone number in public output: #{path.sub(File.join(ROOT, '_site') + '/', '').gsub(us_phone, '[redacted]')}")
end

forbidden_built_paths = [
  "AGENTS.md",
  "AGENTS/index.html",
  "CONTRIBUTING.md",
  "Materials",
  "archive-layout-with-content",
  "categories",
  "collection-archive",
  "cv-json",
  "development_record.md",
  "development_record/index.html",
  "feed.xml",
  "iteration.md",
  "iteration/index.html",
  "markdown",
  "markdown_generator",
  "md",
  "md.html",
  "nmp",
  "nmp.html",
  "non-menu-page",
  "objective.md",
  "objective/index.html",
  "page-archive",
  "posts",
  "resume-json",
  "resume-json.html",
  "scripts",
  "sitemap/index.html",
  "tags",
  "talkmap",
  "talkmap.html",
  "talks",
  "teaching",
  "images/portfolio/temporal-logic-motion",
  "terms",
  "wordpress",
  "year-archive"
]
forbidden_built_paths.each do |relative_path|
  assert(!File.exist?(File.join(ROOT, "_site", relative_path)),
         "nonpublic route or source leaked into the built site: #{relative_path}")
end

public_files_dir = File.join(ROOT, "_site", "files")
public_files = Dir.children(public_files_dir).sort
assert(public_files == ["Wine Quality IPMLP2025.pdf"],
       "public file allowlist changed: #{public_files.join(', ')}")

expected_sitemap_paths = [
  "/",
  "/cv/",
  "/files/Wine%20Quality%20IPMLP2025.pdf",
  "/photography/",
  "/portfolio/",
  "/portfolio/angkor-bloom",
  "/portfolio/ball-picking-robot",
  "/portfolio/climbing-hand-exo",
  "/portfolio/deformation-reconstruction",
  "/portfolio/kv-cache-quantization",
  "/portfolio/smart-home-terminal",
  "/portfolio/water-surface-robot",
  "/portfolio/wine-quality-analysis",
  "/publication/2025-06-15-wine-quality-ensemble",
  "/publication/2026-05-31-deformation-reconstruction",
  "/publications/"
].sort
sitemap_urls = sitemap.scan(%r{<loc>([^<]+)</loc>}).flatten.sort
assert(sitemap_urls == sitemap_urls.uniq,
       "XML sitemap contains duplicate URLs")
sitemap_paths = sitemap_urls.map { |url| URI.parse(url).path }.sort
assert(sitemap_paths == expected_sitemap_paths,
       "XML sitemap does not match the approved public path allowlist")

portfolio_sitemap_paths = expected_sitemap_paths.select { |path| path.start_with?("/portfolio/") && path != "/portfolio/" }
portfolio_sitemap_paths.each do |path|
  public_url = "https://zilangchen.github.io#{path}"
  sitemap_entry = sitemap[%r{<url>\s*<loc>#{Regexp.escape(public_url)}</loc>.*?</url>}m]
  assert(sitemap_entry, "Portfolio URL is missing from the XML sitemap: #{path}")
  assert(!sitemap_entry.include?("<lastmod>"),
         "internal Portfolio sort date leaked into the XML sitemap: #{path}")
end

publication_sitemap_lastmods = {
  "/publication/2025-06-15-wine-quality-ensemble" => "2026-12-06T00:00:00+00:00",
  "/publication/2026-05-31-deformation-reconstruction" => "2026-12-06T00:00:00+00:00"
}
publication_sitemap_lastmods.each do |path, expected_lastmod|
  public_url = "https://zilangchen.github.io#{path}"
  sitemap_entry = sitemap[%r{<url>\s*<loc>#{Regexp.escape(public_url)}</loc>.*?</url>}m]
  assert(sitemap_entry, "Publication URL is missing from the XML sitemap: #{path}")
  assert(sitemap_entry.include?("<lastmod>#{expected_lastmod}</lastmod>"),
         "Publication last-modified date changed in the XML sitemap: #{path}")
end

tracked_materials_output, tracked_materials_status = Open3.capture2(
  "git", "-C", ROOT, "ls-files", "--", "Materials"
)
assert(tracked_materials_status.success?,
       "could not inspect tracked Materials files")
tracked_materials = tracked_materials_output.lines.map(&:strip)
assert(tracked_materials.empty?,
       "Materials remains tracked in the current Git tree")
tracked_ds_store_output, tracked_ds_store_status = Open3.capture2(
  "git", "-C", ROOT, "ls-files", "--", "*DS_Store"
)
assert(tracked_ds_store_status.success?,
       "could not inspect tracked .DS_Store files")
tracked_ds_store = tracked_ds_store_output.lines.map(&:strip)
assert(tracked_ds_store.empty?,
       "one or more .DS_Store files remain tracked")

site_files = Dir.glob(File.join(ROOT, "_site", "**", "*"), File::FNM_DOTMATCH).select do |path|
  File.file?(path)
end
# Check source control as well as the build, including assets with no referring page.
tracked_paths, tracked_status = Open3.capture2("git", "-C", ROOT, "ls-files", "-z")
assert(tracked_status.success?, "could not check public asset paths")
built_paths = site_files.map { |path| path.delete_prefix(File.join(ROOT, "_site/")) }
project_asset = %r{\Aimages/(?:home|portfolio)/(?:grasp|tactile)(?:[/_.-]|$)}i
assert((tracked_paths.split("\0") + built_paths).none? { |path| path.match?(project_asset) },
       "project-specific media must be absent from the public source and build")
assert(built_paths.select { |path| path.start_with?(grasp_route[1..-1]) } == ["#{grasp_route[1..-1]}index.html"],
       "only the status document may be served under the project URL")

site_bytes = site_files.sum { |path| File.size(path) }
# Retain the existing research-site cap; the new approved photography collection
# has a separate bounded image allowance, using lazy-loaded display derivatives.
photo_bytes = site_files.select { |path| path.include?("/_site/images/photography/") }.sum { |path| File.size(path) }
assert(site_bytes - photo_bytes < 160 * 1024 * 1024,
       "research site exceeds its unchanged 160 MiB public-surface budget")
assert(photo_bytes < 64 * 1024 * 1024,
       "photography derivatives exceed their 64 MiB archive allowance: #{photo_bytes} bytes")

assert(not_found.include?("is no longer public"),
       "404 page does not explain that a former public route may have been withdrawn")
["Home", "Portfolio", "Publications", "CV"].each do |label|
  assert(not_found.include?(">#{label}</a>"),
         "404 page is missing the #{label} recovery link")
end

primary_public_pages = [home, portfolio, cv, publications]
assert(primary_public_pages.none? { |html| html.include?("/feed.xml") },
       "Feed discovery remains on a primary public page")
assert(primary_public_pages.none? { |html| html.include?('href="/sitemap/"') },
       "HTML Sitemap remains linked from a primary public page")

profile_pages = [home, cv, publications]
assert(profile_pages.all? { |html| html.include?("University of Pennsylvania") },
       "Penn affiliation is missing from a profile sidebar")

navigation_order = ['/portfolio/">Portfolio</a>', '/publications/">Publications</a>', '/cv/">CV</a>', '/photography/">Photography</a>']
navigation_positions = navigation_order.map { |link| home.index(link) }
assert(navigation_positions.all?, "one or more primary navigation links are missing")
assert(navigation_positions == navigation_positions.sort,
       "primary navigation is not ordered as Portfolio, Publications, CV, Photography")

active_navigation = {
  home => /masthead__menu-item--lg persist is-active.*?aria-current="page".*?>Overview<\/a>/m,
  portfolio => /masthead__menu-item is-active.*?href="[^"]*\/portfolio\/" aria-current="page">Portfolio<\/a>/m,
  deformation_portfolio => /masthead__menu-item is-active.*?href="[^"]*\/portfolio\/" aria-current="location">Portfolio<\/a>/m,
  kv_cache_portfolio => /masthead__menu-item is-active.*?href="[^"]*\/portfolio\/" aria-current="location">Portfolio<\/a>/m,
  publications => /masthead__menu-item is-active.*?href="[^"]*\/publications\/" aria-current="page">Publications<\/a>/m,
  deformation_publication => /masthead__menu-item is-active.*?href="[^"]*\/publications\/" aria-current="location">Publications<\/a>/m,
  cv => /masthead__menu-item is-active.*?href="[^"]*\/cv\/" aria-current="page">CV<\/a>/m
}
active_navigation.each do |html, pattern|
  assert(html.match?(pattern), "current primary navigation item is not marked active")
end
assert(home.scan(/<h1\b/).length == 1 && home.include?('<h1 class="overview-name">Zilang Chen</h1>'),
       "retain one accessible name heading for screens without the profile rail")
intro = home[%r{<header class="overview-intro">(.*?)</header>}m, 1]
assert(intro && intro.match?(%r{<p class="overview-bio">.*?master’s student at Penn.*?research intern.*?<a href="https://lingjie0206.github.io/">Prof. Lingjie Liu</a>.*?Penn Computer Graphics Lab.*?</p>.*?<h2 id="interests-title">Research Interests</h2>}m) &&
       intro.scan(/<li>/).length == 2, "introduce the Penn internship before the two research interests")
assert(home.include?('aria-label="Toggle navigation menu"'),
       "masthead menu button is missing an accessible name")
assert(home.include?('aria-controls="site-nav-hidden-links" aria-expanded="false"'),
       "masthead menu button is missing disclosure state attributes")
assert(home.include?('role="button" tabindex="0" aria-label="Toggle color theme"'),
       "theme control is not keyboard focusable or named")

home_required = [
  "Research Interests", "Tactile Manipulation", "Reinforcement Learning for Adaptive Robot Skills",
  "Selected Research", "Robotic Systems", "Recent Publications",
  "train and evaluate soft-robot reconstruction models", "sensor acquisition software",
  "IROS 2026 · Second author",
  "Published in <em>IEEE/RSJ IROS 2026</em>.",
  "Published in <em>IPMLP 2025</em> · Proceedings published by ACM."
]
home_required.each { |text| assert(home.include?(text), "homepage is missing: #{text}") }

home_forbidden = [
  '<h2 id="contact">',
  '<h2 id="education">',
  '<h2 id="research-experience">',
  '<h2 id="project-experience">',
  '<h2 id="honors--awards">',
  "Real-Time Robotic-Arm Motion Planning from Temporal Logic",
  "Top 10%",
  "Top 20%",
  "Top 30%",
  "Proceedings of the 2nd International Conference on Image Processing, Machine Learning, and Pattern Recognition"
]
home_forbidden.each do |text|
  assert(!home.include?(text), "CV-style detail remains on the redesigned homepage: #{text}")
end

reconstruction_heading = '<h3><a href="/portfolio/deformation-reconstruction">Zero-Shot Deformation Reconstruction for Soft Robots</a></h3>'
home_project_titles = [home_grasp_link, reconstruction_heading]
positions = home_project_titles.map { |title| home.index(title) }
assert(positions.all? && positions == positions.sort, "Selected Research must lead with GRASP, followed by reconstruction")
features = home.scan(/<article class="research-feature"[^>]*>(.*?)<\/article>/m).map(&:first)
assert(features.one?, "homepage must have exactly the selected research features")
assert(!home.match?(/kv[- ]cache[- ]quantization|id="kv-research"/i), "the KV-cache thesis must stay off the overview")
assert(features.first.include?('reconstruction-demo.mp4') && features.first.scan(/<video\b/).length == 1,
       "homepage reconstruction demo must belong to the reconstruction research feature")
# Validate header illustrations separately from research films, which have native controls and captions.
def demo_tags(html)
  html.scan(/<video\b[^>]*>/).reject { |tag| tag.start_with?('<video class="panda-loop"') }
end
assert(demo_tags(home.split('id="selected-title"', 2).first).empty?,
       "homepage demo must not be detached above Selected Research")
affordarium_site = "https://zilangchen.github.io/affordarium/"
stratapose_site = "https://zilangchen.github.io/stratapose/"
assert(features.first.include?(reconstruction_heading) && features.first.include?("<summary>My contribution</summary>"),
       "the reconstruction feature must show its full academic title as the project link and retain the contribution")
["climbing-hand-exo", "ball-picking-robot", "angkor-bloom"].each do |slug|
  assert(home.include?(%{href="/portfolio/#{slug}"}), "missing engineering project: #{slug}")
end
robotics = home[/<section\b[^>]*aria-labelledby="engineering-title".*?<\/section>/m]
feature = robotics && robotics[/<article id="stratapose".*?<\/article>/m]
assert(feature && feature.include?(%{href="#{stratapose_site}"}) && feature.include?('/images/home/stratapose-robot4-pick-and-place.mp4'),
       "the StrataPose card must link directly to the project website")
assert(feature.include?('/images/home/stratapose-robot4-pick-and-place.webp') && robotics.index(feature) < robotics.index('class="engineering-grid"'),
       "the existing Robot 4 feature must precede the smaller engineering cards")
field_feature = robotics[/<article id="affordarium".*?<\/article>/m]
assert(field_feature && field_feature.include?(%{href="#{affordarium_site}"}) &&
       robotics.index(field_feature) < robotics.index('class="engineering-grid"'),
       "Affordarium must be a peer feature with a direct project link")
[field_feature, feature].each do |system|
  copy = system[%r{<p class="system-summary">([^<>]+)</p>}, 1]
  assert(copy && copy.match?(/\A[^.!?]+\.\z/) && !copy.match?(/footage|excerpt|video|\d+ s\b/i),
         "introduce each robotic system with one sentence about the project")
  assert(system.match?(%r{<details class="film-notes">.*?href="[^"]+".*?</details>}m),
         "video credits must remain available in the project notes")
end
assert(robotics.scan(/<figcaption[^>]+class="visually-hidden"/).size == 4,
       "keep video descriptions accessible without repeating them beside the summaries")
assert(robotics.include?("SCUT’s RobotIC Lab"), "credit the ROBOCON team on Overview")
[field_feature, portfolio].each do |page|
  ['affordarium-high-basket.mp4', 'affordarium-high-basket.webp', '13.2 s excerpt',
   'real-car.html#real-high-basket', 'Zilang Chen, Xi Chen and Hengrun Zhao',
   'https://creativecommons.org/licenses/by/4.0/'].each do |credit|
    assert(page.include?(credit), "missing Affordarium field film or credit: #{credit}")
  end
end
assert(home.scan('class="profile-publication"').length == 2, "expected two recent publications")
outputs = ["Zero-Shot Deformation Reconstruction for Soft Robots Using a Flexible Sensor Array and Cage-Based 3D Gaussian Modeling", "Wine Quality Prediction with Ensemble Trees"].map { |title| home.index(title) }
assert(outputs.all? && outputs == outputs.sort, "publications must be newest first")
["/portfolio/", "/publications/", "/cv/"].each do |path|
  assert(home.include?(%{href="#{path}"}), "missing profile navigation: #{path}")
end
# User-approved muted loops are started in view by the shared media controller.
home_films = {
  "deformation-research" => "reconstruction-demo.mp4",
  "affordarium" => "affordarium-high-basket.mp4",
  "stratapose" => "stratapose-robot4-pick-and-place.mp4",
  "climbing-exoskeleton" => "exoskeleton-rig.mp4",
  "ball-collecting" => "ball-collection.mp4"
}
home_films.each do |id, name|
  card = home[/<article\b[^>]*\bid="#{id}"[^>]*>.*?<\/article>/m]
  assert(card && card.scan(/<video\b/).length == 1 && card.match?(%r{<source src="[^"]*/#{Regexp.escape(name)}" type="video/mp4"\s*/?>}),
         "homepage card #{id} must play its own demonstration")
end
[home, deformation_portfolio].each_with_index do |html, i|
  videos = demo_tags(html)
  assert(videos.length == (i.zero? ? home_films.length : 3), "unexpected number of edited demos")
  videos.each do |tag|
    %w[controls muted playsinline].each { |attr| assert(tag.match?(/\b#{attr}\b/), "video missing #{attr}") }
    expected_preload = i.zero? ? 'none' : 'metadata'
    assert(tag.include?(%{preload="#{expected_preload}"}) && tag.include?('data-autoplay'), "edited demos must use viewport autoplay and the correct preload behavior")
    assert(tag.include?('aria-describedby='), "video needs its descriptive caption")
  end
  html.scan(/<(?:img|source)\b[^>]*src="([^"#]+)"/).flatten.each do |src|
    next unless src.start_with?("/")
    assert(File.file?(File.join(ROOT, "_site", src.sub(%r{\A/}, ""))), "missing media: #{src}")
  end
end
["point displacement", "least squares", "different training objectives", "not attributed to a new run", "not calibrated pressure values", "not yet integrated", "reliable shear sensing still needs validation"].each do |text|
  assert(deformation_portfolio.include?(text), "missing project evidence boundary: #{text}")
end
story_ids = %w[contributions-title method-title sensor-title training-title results-title limits-title paper-title]
story_positions = story_ids.map { |id| deformation_portfolio.index(%{id="#{id}"}) }
assert(story_positions.all? && story_positions == story_positions.sort, "project story sections are out of order")

cv_required = [
  "Email:</strong> zilang@engineering.upenn.edu",
  "Location:</strong> Philadelphia, PA, USA",
  "M.S.E. in Mechanical Engineering and Applied Mechanics",
  "Visiting Student, UCLA Summer Sessions",
  "ISURE Summer Research Program, University of Notre Dame",
  "Sep 2024 – Jan 2025",
  "100% pass rates on both Needle tests",
  "primary task-level retrieval failure trigger",
  "complete KIVI-style/RoleAlign comparisons",
  "73.4% relative to FP16",
  "40% at 32K relative to the reference INT4 path",
  "Ecoflex",
  "R/R0 normalization",
  "Co-designed and executed the acquisition protocol",
  "separate inverse distance weighting step",
  "RTX 3070 Ti",
  "robot-specific retraining",
  "arXiv:2603.19543",
  "OneNET",
  "iFLYTEK Spark LLM",
  "pp. 162–170",
  "soft-robot fabrication",
  "Embedded Systems &amp; Electronics",
  "ROBOCON Third Prize in the National College Student Robotics Competition"
]
cv_required.each do |text|
  assert(cv.include?(text), "updated or retained CV detail is missing: #{text}")
end

cv_forbidden = [
  "https://github.com/zilangchen/LLM_KVCache_Quantization",
  "Phone number:",
  "(Personal)",
  "Math 156 Machine Learning",
  "Huashu Cup Mathematical Modeling Competition",
  "dominant retrieval failure trigger",
  "ISURE, University of Notre Dame",
  "Research Workshop: Computer Vision and Robot Sensors",
  "Real-Time Robotic Arm Motion Control Algorithm Based on Temporal Logic",
  "International Summer Undergraduate Research Experience (ISURE)",
  "Top 10%",
  "Top 20%",
  "Top 30%",
  "OneNet",
  "Xinghuo LLM",
  "TinyML",
  "on-chip inference",
  "extensive mechanical assembly",
  "soft robot manufacture",
  "Certificate of Achievement",
  "Angkor Bloom"
]
cv_forbidden.each do |text|
  assert(!cv.include?(text), "removed or superseded CV detail remains: #{text}")
end

cv_research_section = cv[/<h2 id="research-experience">.*?(?=<h2 id="publications">)/m]
assert(cv_research_section, "CV Research Experience section could not be extracted")
assert(cv_research_section.match?(%r{</h2>\s*#{Regexp.escape(grasp_plain)}\s*<p><strong>KV Cache Quantization}),
       "the status line must stand alone before the dated CV projects")
cv_research_projects = [
  "KV Cache Quantization for Efficient Large Language Model Inference",
  "Zero-Shot Deformation Reconstruction for Soft Robots Using a Flexible Sensor Array and Cage-Based 3D Gaussian Modeling",
  "Embedded Smart Home Terminal Based on Lightweight Machine Learning",
  "A Unified, Leak-Free Comparative Study of Wine Quality",
  "Remote-Controlled Multifunctional Ball-Collecting Robot"
]
cv_research_positions = cv_research_projects.map { |title| cv_research_section.index(title) }
assert(cv_research_positions.all?, "one or more CV research projects are missing")
assert(cv_research_positions == cv_research_positions.sort,
       "CV research projects are not in the expected order")
cv_research_positions.each_with_index do |start_position, index|
  end_position = cv_research_positions[index + 1] || cv_research_section.length
  project_html = cv_research_section[start_position...end_position]
  bullet_count = project_html.scan(/<li>/).length
  assert(bullet_count == 3,
         "CV research project does not contain exactly 3 bullet points: #{cv_research_projects[index]}")
end

cv_publication_heading = cv.index('<h2 id="publications">')
cv_skills_heading = cv.index('<h2 id="skills">')
assert(cv_publication_heading && cv_skills_heading,
       "CV Publications or Skills heading is missing")
assert(cv_publication_heading < cv_skills_heading,
       "CV Publications section is not placed before Skills")

cv_publication_section = cv[/<h2 id="publications">.*?(?=<h2 id="skills">)/m]
assert(cv_publication_section, "CV Publications section could not be extracted")
wine_cv_position = cv_publication_section.index("Wine Quality Prediction with Ensemble Trees")
deformation_cv_position = cv_publication_section.index("Zero-Shot Deformation Reconstruction for Soft Robots")
assert(wine_cv_position && deformation_cv_position,
       "one or more CV publication entries are missing")
assert(wine_cv_position < deformation_cv_position,
       "first-author wine paper is not listed before the IROS paper in the CV")

forbidden = [
  "zilangchen2026@163.com",
  "+86 136-6002-1792",
  "ICRA 2026",
  "Under Review"
]
all_checked = [home, portfolio, cv, publications].join("\n")
forbidden.each do |text|
  assert(!all_checked.include?(text), "stale public text remains: #{text}")
end
scholar_url = "https://scholar.google.com/citations?user=zOJdQf0AAAAJ&hl=en"
[home, portfolio, cv, publications].each do |html|
  assert(CGI.unescapeHTML(html).include?(%{href="#{scholar_url}"}),
         "public page is missing the confirmed Google Scholar profile link")
end
assert(home.include?('Google Scholar'),
       "homepage author profile is missing the Google Scholar label")
assert(home.include?(%{"sameAs" : ["#{scholar_url}","https://github.com/zilangchen"]}),
       "homepage structured data is missing the Scholar and GitHub identity links")
assert(!home.include?('"sameAs" : null'),
       "homepage structured data still emits a null sameAs value")
[cv, publications].each do |html|
  assert(html.include?('Google Scholar') && html.include?('class="research-shell"'),
         "full-width research layout must retain direct profile navigation")
end
assert(home.include?('aria-label="Profile links"') && home.include?('data-copy-email="zilang@engineering.upenn.edu"'),
       "homepage must expose its profile links directly")
google_verification = "-niFTE1mqY_p-wCFZrDotBuV9nIQ8DHRMZOmRXUss_s"
assert(home.include?(%{<meta name="google-site-verification" content="#{google_verification}"}),
       "homepage is missing the Google Search Console verification tag")
iros_status = 'Published in <i>IEEE/RSJ IROS 2026</i> · <time datetime="2026-09">September 2026</time>'
assert([publications, deformation_publication].all? { |html| html.include?(iros_status) },
       "IROS listing and detail must show the published proceedings and the verified month")
assert(publications.include?("<i>IPMLP 2025</i> · Proceedings published by ACM ·"),
       "publication listing does not use the approved IPMLP venue wording")
assert(!publications.include?("Recommended citation:"),
       "publication listing still exposes full recommended citations")

arxiv_title = "Zero-Shot Deformation Reconstruction for Soft Robots Using a Flexible Sensor Array and Cage-Based 3D Gaussian Modeling"
publication_pages = [home, cv, publications, deformation_publication, deformation_portfolio]
assert(publication_pages.all? { |html| html.include?(arxiv_title) || html.include?("Zero-Shot Deformation Reconstruction for Soft Robots") },
       "the current public deformation-reconstruction title is not synchronized")
assert(deformation_publication.include?('href="https://arxiv.org/abs/2603.19543"'),
       "arXiv abstract link is missing")
assert(deformation_publication.include?('href="https://arxiv.org/pdf/2603.19543"'),
       "arXiv PDF link is missing")
iros_doi_link = 'href="https://doi.org/10.1109/IROS61738.2026.11776700"'
assert(publication_pages.all? { |html| html.include?(iros_doi_link) },
       "a primary IROS publication surface is missing the proceedings DOI")
assert(publication_pages.none? { |html| html.match?(%r{Accepted to (?:<(?:i|em)>)?IEEE/RSJ IROS 2026|IROS 2026 · Accepted}i) },
       "an IROS publication surface still presents the paper as accepted")
assert([cv, deformation_publication, deformation_portfolio].all? { |html| html.include?("6515–6522") },
       "IROS proceedings pages are missing")
assert(!deformation_publication.include?('itemprop="datePublished"') &&
       !deformation_publication.include?('property="article:published_time"'),
       "the month-only IROS record exposes an exact publication day")

deformation_required = ["0.67 IoU", "0.65 SSIM", "3.48 mm Chamfer", "4.9°", "5 FPS", "static geometric proxy"]
deformation_required.each do |text|
  assert(deformation_publication.include?(text), "current arXiv result or scope is missing: #{text}")
end

stale_publication_claims = [
  "Real-Time Camera-Free Deformation Reconstruction via Flexible Sensor Array and Cage-Based Deformation Model",
  "&lt;5% mean 3D displacement error",
  "Multi-Objective Tuning",
  "mutual information ranking",
  "95% CI",
  "significance testing",
  "90%+ of the predictive signal",
  "128GB DDR5",
  "All code, configurations, and detailed experimental logs",
  "Dimensionality reduction to these five variables"
]
corrected_pages = [home, cv, publications, deformation_publication, wine_publication, deformation_portfolio, wine_portfolio].join("\n")
stale_publication_claims.each do |text|
  assert(!corrected_pages.include?(text), "stale or unsupported publication claim remains: #{text}")
end

assert(wine_publication.include?("Weighted F1 is the sole hyperparameter-optimization objective"),
       "wine optimization objective is not corrected")
assert(wine_publication.include?("512 GB RAM"), "wine compute specification is not corrected")
assert(wine_publication.include?("162–170"), "wine proceedings page range is missing")
wine_online_date = 'Published online <time datetime="2025-09-15">September 15, 2025</time>'
assert([publications, wine_publication].all? { |html| html.include?(wine_online_date) },
       "the IPMLP online publication date is missing or confused with the conference dates")
assert(wine_publication.include?("July 12–13, 2025"), "IPMLP conference dates are missing")
assert(deformation_publication.include?("from September 27 to October 1, 2026"),
       "IROS conference dates are missing")
assert(wine_publication.include?("View ACM Record"), "ACM DOI link label is misleading")
assert(wine_publication.include?("Download PDF"), "local wine PDF link is missing")
assert(wine_publication.include?("<i>IPMLP 2025</i> · Proceedings published by ACM ·"),
       "wine detail page does not use the approved IPMLP venue wording")
assert(wine_publication.include?("Recommended citation:"),
       "wine detail page no longer exposes its recommended citation")
assert(deformation_publication.include?("Recommended citation:"),
       "IROS detail page no longer exposes its recommended citation")
assert(cv.include?("Proceedings of the 2nd International Conference on Image Processing, Machine Learning, and Pattern Recognition"),
       "wine citation data was removed from the CV")
assert(![home, publications, wine_publication, wine_portfolio].join("\n").include?("ACM IPMLP 2025"),
       "superseded IPMLP venue wording remains on a primary publication surface")
wine_portfolio_required = [
  "began as a UCLA Summer Sessions course project",
  "independently expanded into a sole-authored conference paper",
  "Observed ratings span <strong>3–8 for red wine and 3–9 for white wine</strong>",
  "each model-and-dataset combination",
  "46.3 minutes",
  "Independently designed and implemented the complete machine-learning and evaluation pipeline",
  "not a deployed production or real-time quality-control system",
  "does not provide a public code repository",
  "proceedings published by ACM",
  'href="https://doi.org/10.1145/3759928.3759955"'
]
wine_portfolio_required.each do |text|
  assert(wine_portfolio.include?(text),
         "corrected wine-quality detail is missing: #{text}")
end

wine_portfolio_forbidden = [
  "ACM IPMLP 2025",
  "state-of-the-art",
  "first comprehensive",
  "ensuring no data leakage",
  "real-time quality control systems",
  "The paper reports releasing",
  "Fully documented pipeline enables"
]
wine_portfolio_forbidden.each do |text|
  assert(!wine_portfolio.include?(text),
         "unsupported wine-quality claim remains: #{text}")
end

publication_title_positions = [arxiv_title, "Wine Quality Prediction with Ensemble Trees"].map do |title|
  publications.index(title)
end
assert(publication_title_positions.all?, "one or more publication titles are missing")
assert(publication_title_positions == publication_title_positions.sort,
       "publication entries are not ordered newest first")
assert(!publications.match?(/<p class="archive__item-excerpt"[^>]*>\s*<\/p>/),
       "publication listing contains an empty excerpt paragraph")

exo_video_tag = exo_portfolio[/<video\b[^>]*>/]
assert(exo_video_tag && exo_video_tag.include?('preload="metadata"') && exo_video_tag.include?("playsinline"),
       "exoskeleton demo must use inline, metadata-only playback")
assert(exo_portfolio.include?('src="/images/portfolio/climb-exo/exoskeleton-demo.mp4" type="video/mp4"'),
       "exoskeleton demo is missing its browser-compatible MP4 source")
assert(!exo_portfolio.include?('type="video/quicktime"'),
       "exoskeleton demo reverted to the unsupported QuickTime source")
assert(File.file?(File.join(ROOT, "_site/images/portfolio/climb-exo/exoskeleton-poster.jpg")),
       "exoskeleton video poster is missing")

portfolio_titles = [
  "Zero-Shot Deformation Reconstruction for Soft Robots",
  "Climbing-Assisted Hand Exoskeleton",
  "Embedded Smart Home Terminal Based on Lightweight Machine Learning",
  "Wine Quality Prediction with Ensemble Trees: A Unified, Leak-Free Comparative Study",
  "Remote-Controlled Multifunctional Ball-Collecting Robot",
  "ROBOCON 2023 “Casting Flowers over Angkor Wat”",
  "Biomimetic Water Surface Robot with Automatic Obstacle Avoidance"
]
portfolio_title_positions = portfolio_titles.map { |title| portfolio.index(title) }
assert(portfolio_title_positions.all?, "one or more visible portfolio projects are missing")
assert(portfolio_title_positions == portfolio_title_positions.sort,
       "portfolio entries are not ordered by latest project end date")
assert(!portfolio.include?("Real-Time Robotic Arm Motion Control Algorithm Based on Temporal Logic"),
       "hidden temporal-logic project remains in the portfolio listing")
temporal_output = File.join(ROOT, "_site", "portfolio", "temporal-logic-motion-planning.html")
assert(!File.exist?(temporal_output), "hidden temporal-logic detail page was generated")

portfolio_periods = [
  "Jan 2026 – May 2026",
  "Jul 2025 – Sep 2025",
  "Feb 2025 – Jun 2025",
  "Sep 2024 – Jan 2025",
  "Jun 2024 – Aug 2024",
  "Feb 2024 – Jul 2024",
  "Dec 2022 – Jul 2023",
  "Sep 2022 – Jan 2023"
]
assert(portfolio.scan("Project period:").length == 10,
       "portfolio cards do not consistently label project periods")
portfolio_periods.each do |period|
  assert(portfolio.include?(period), "portfolio period is missing: #{period}")
end
assert(!portfolio.include?("Project date:"), "portfolio listing still exposes exact sort dates")
assert(deformation_portfolio.include?("Project period:"),
       "deformation project detail does not label its period clearly")
assert(!deformation_portfolio.include?('itemprop="datePublished"'),
       "portfolio detail incorrectly exposes its hidden sort date as a publication date")
assert(!angkor_portfolio.include?("Top 30%"), "unsupported RoboCon ranking remains")
assert(angkor_portfolio.include?("July 5–8, 2023"),
       "verified RoboCon national-finals dates are missing")
angkor_required = [
  "National Third Prize",
  'href="https://github.com/SCUT-RobotIC"',
  "SCUT RobotIC Lab",
  "Rabbit Robot",
  "laser cutting and 3D printing",
  "fabrication and assembly of the ring pickup mechanism",
  "limited contribution to the embedded implementation",
  "official award list"
]
angkor_required.each do |text|
  assert(angkor_portfolio.include?(text), "RoboCon detail is missing confirmed content: #{text}")
end
angkor_forbidden = [
  "Control system development and implementation",
  "Strategic planning and competition execution",
  "Mechanical design and fabrication of robot components",
  'href="#"'
]
angkor_forbidden.each do |text|
  assert(!angkor_portfolio.include?(text), "unsupported RoboCon content remains: #{text}")
end
assert(deformation_portfolio.include?('href="https://arxiv.org/abs/2603.19543"'),
       "deformation project detail is missing its current public manuscript link")

portfolio_teaser_links = portfolio.scan(
  /<a class="archive__item-teaser-link" href="([^"]+)" aria-label="Explore project: ([^"]+)">/
)
project_destinations = portfolio_sitemap_paths + [affordarium_site, stratapose_site]
assert(portfolio_teaser_links.map(&:first).sort == project_destinations.sort,
       "each Portfolio teaser must link to its original detail page or its official project site")
portfolio_teaser_links.each do |_href, label|
  assert(!label.strip.empty?, "Portfolio teaser link has an empty accessible label")
end
assert(!portfolio.include?('data-lightbox="portfolio-main"'),
       "Portfolio listing still opens cover images in a lightbox")

portfolio_detail_pages = {
  "KV-cache quantization" => kv_cache_portfolio,
  "deformation reconstruction" => deformation_portfolio,
  "hand exoskeleton" => exo_portfolio,
  "smart-home terminal" => smart_home_portfolio,
  "wine-quality analysis" => wine_portfolio,
  "ball-picking robot" => ball_robot_portfolio,
  "RoboCon Angkor Bloom" => angkor_portfolio,
  "water-surface robot" => water_robot_portfolio
}
portfolio_detail_pages.each do |name, html|
  assert(html.match?(%r{<nav class="page__back-nav" aria-label="Portfolio navigation">.*?<a class="page__back-link" href="[^"]*/portfolio/">.*?Back to Portfolio}m),
         "#{name} detail is missing the Back to Portfolio link")
  assert(!html.include?('href="#" class="pagination--pager disabled"'),
         "#{name} detail still exposes a disabled pagination link as href=#")
  assert(html.include?('<nav class="pagination" aria-label="Project pagination">') ||
         !html.include?('<nav class="pagination"'),
         "#{name} detail pagination landmark is missing an accessible name")
  assert(!html.include?('property="article:published_time"'),
         "#{name} detail exposes its internal sort date as an article publication date")
end
assert(!deformation_publication.include?('class="page__back-link"'),
       "Portfolio back navigation leaked into a publication detail")
assert(deformation_portfolio.include?('data-lightbox="gallery"'),
       "project-detail Gallery lightbox behavior is missing")

kv_cache_required = [
  "KV Cache Quantization for Efficient Large Language Model Inference",
  "Jan 2026 – May 2026",
  "Prof. Ziqian Zeng",
  "six instruction models",
  "INT4-RoleAlign",
  "Needle-single-retrieval",
  "MK-NIAH-2",
  "complete KIVI-style/RoleAlign comparisons under the reported five-seed protocol",
  "190.23 ms to 113.16 ms",
  "43.13 ms FP16 latency baseline",
  "64 generated tokens",
  "10 runs",
  "not total model memory or end-to-end peak GPU memory",
  "This is a within-INT4 backend comparison",
  "AutoK",
  "73.4%",
  "behavior-guided-framework.png",
  "int4-rolealign-axes.png",
  "Behavior-guided KV-cache quantization framework connecting offline calibration and sensitivity-based budget allocation to read-only online inference",
  "INT4-RoleAlign diagram showing per-channel Key quantization for attention ranking and per-token Value quantization for content aggregation",
  "My Contribution"
]
kv_cache_required.each do |text|
  assert(kv_cache_portfolio.include?(text),
         "KV-cache project detail is missing confirmed content: #{text}")
end
kv_cache_forbidden = [
  "https://github.com/zilangchen/LLM_KVCache_Quantization",
  "EMNLP 2026",
  "submitted to EMNLP",
  "accepted to EMNLP",
  "published at EMNLP",
  "provides a universal speedup",
  "TPOT by approximately 40% relative to FP16"
]
kv_cache_forbidden.each do |text|
  assert(!kv_cache_portfolio.include?(text),
         "unsupported KV-cache claim remains: #{text}")
end
assert(kv_cache_portfolio.index("behavior-guided-framework.png") <
       kv_cache_portfolio.index("K/V Role-Aware Low-Bit Quantization"),
       "behavior-guided framework is not placed before the role-aware quantization section")
assert(kv_cache_portfolio.index("int4-rolealign-axes.png") <
       kv_cache_portfolio.index("kv-error-heatmap.png"),
       "INT4-RoleAlign axes figure is not placed before the diagnostic results")
["73.4", "four representative configurations", "not total GPU memory"].each do |text|
  assert(portfolio.include?(text), "Portfolio is missing the KV-cache storage measurement or its scope: #{text}")
end
assert(portfolio.index("KV Cache Quantization for Efficient Large Language Model Inference") <
       portfolio.index("Zero-Shot Deformation Reconstruction for Soft Robots"),
       "KV-cache must precede reconstruction in Portfolio")

smart_home_required = [
  "89.1% validation accuracy",
  "seven Chinese command classes",
  "OneNET Device Control",
  "iFLYTEK Spark Voice Dialogue",
  "weather and time queries",
  "This subsystem did <strong>not</strong> generate device-control commands",
  "1.8-inch ST7735S TFT display",
  "INMP441 digital microphone",
  "MAX98357 I2S audio amplifier",
  "My Contribution",
  "Led project planning, task coordination, and team-wide integration",
  "Sep 2024 – Jan 2025",
  'preload="metadata"',
  'poster="/images/portfolio/smart-home/web/poster.jpg"'
]
smart_home_required.each do |text|
  assert(smart_home_portfolio.include?(text),
         "corrected smart-home detail is missing: #{text}")
end

smart_home_forbidden = [
  "96.2",
  "8 h Mandarin",
  "13-dim MFCC",
  "120 k-parameter",
  "28 mW",
  "45 mA",
  "10 Mandarin/English",
  "4-layer PCB",
  "KiCad",
  "CMSIS-NN",
  "FreeRTOS",
  "OTA update",
  "24-hour soak tests",
  "achieving production-ready performance",
  "GitHub (partial)"
]
smart_home_forbidden.each do |text|
  assert(!smart_home_portfolio.include?(text),
         "unsupported smart-home claim remains: #{text}")
end
assert(!smart_home_portfolio.include?('href="#"'),
       "smart-home detail still contains a placeholder link")
assert(!smart_home_portfolio.include?("2025-01-31"),
       "smart-home internal sort date is visible in the public detail page")

smart_home_synced_pages = [cv, smart_home_portfolio]
assert(smart_home_synced_pages.all? { |html| html.include?("Sep 2024 – Jan 2025") },
       "smart-home project period is not synchronized")
assert(smart_home_synced_pages.all? { |html| html.include?("89.1%") },
       "smart-home validation accuracy is not synchronized")
assert(smart_home_synced_pages.all? { |html| html.include?("seven") },
       "smart-home seven-class scope is not synchronized")

ball_robot_required = [
  "Remote-Controlled Multifunctional Ball-Collecting Robot",
  "Feb 2024 – Jul 2024",
  "second overall in the final course competition",
  "50 cm × 50 cm × 50 cm",
  "C50C controller built around the STM32F407VET6",
  "24 V, 1:51 planetary-geared brushed motors",
  "My Contribution",
  "Wrote most of the STM32 control program",
  "Co-tuned the PID and PWM motor-control behavior",
  "Solely operated the robot by remote control during the competition",
  "¥3,401.43",
  'preload="metadata"',
  'poster="/images/portfolio/ball-robot/web/poster.jpg"'
]
ball_robot_required.each do |text|
  assert(ball_robot_portfolio.include?(text),
         "corrected ball-robot detail is missing: #{text}")
end

ball_robot_forbidden = [
  "Remote-Controlled Multifunctional Ball Picking and Placing Robot",
  "28 N",
  "1.2 m",
  "&lt;3 °",
  "7.4 V",
  "5200 mAh",
  "20 min",
  "35°",
  "12-litre",
  "45 s",
  "30 % faster",
  "6 basketballs",
  "60 ping-pong balls",
  "15 tennis-ball equivalents",
  "L298N",
  "carbon-PETG",
  "180 g",
  "magnetic-encoder",
  "stable trajectory tracking",
  "precise grasp-transport-drop"
]
ball_robot_forbidden.each do |text|
  assert(!ball_robot_portfolio.include?(text),
         "unsupported ball-robot claim remains: #{text}")
end

ball_robot_synced_pages = [cv, ball_robot_portfolio]
assert(ball_robot_synced_pages.all? { |html| html.include?("Remote-Controlled Multifunctional Ball-Collecting Robot") },
       "ball-robot title is not synchronized")
assert(ball_robot_synced_pages.all? { |html| html.include?("Feb 2024 – Jul 2024") },
       "ball-robot project period is not synchronized")
assert(ball_robot_synced_pages.all? { |html| html.include?("second overall") },
       "ball-robot competition result is not synchronized")

water_robot_required = [
  "Rather than relying on surface tension for buoyancy",
  "under the supervision of Prof. Ye Chen",
  "1.66 kg",
  "not retained in the final system",
  "Led the mechanical design and SolidWorks modeling",
  "Contributed to the Arduino control program, PWM motor control, and ultrasonic obstacle-avoidance logic",
  "Took primary responsibility for the 3D-printing workflow and prototype testing",
  'preload="metadata"',
  'poster="/images/portfolio/water-robot/web/poster.jpg"',
  'class="demo-media demo-media--portrait"'
]
water_robot_required.each do |text|
  assert(water_robot_portfolio.include?(text),
         "corrected water-surface robot detail is missing: #{text}")
end

water_robot_forbidden = [
  "simplified PID",
  "zero-radius turns",
  "recognises target marker",
  "without contact",
  "reached the goal area autonomously",
  "carbon-fibre legs",
  "monocular vision",
  "search and rescue",
  "decontamination",
  "twin L298N",
  "Design Files (STL)"
]
water_robot_forbidden.each do |text|
  assert(!water_robot_portfolio.include?(text),
         "unsupported water-surface robot claim remains: #{text}")
end

project_galleries = {
  "KV-cache quantization" => [kv_cache_portfolio, 5, 5],
  "deformation reconstruction" => [deformation_portfolio, 5, 5],
  "hand exoskeleton" => [exo_portfolio, 2, 2],
  "smart-home terminal" => [smart_home_portfolio, 3, 8],
  "wine-quality analysis" => [wine_portfolio, 7, 7],
  "ball-picking robot" => [ball_robot_portfolio, 3, 5],
  "RoboCon Angkor Bloom" => [angkor_portfolio, 2, 8],
  "water-surface robot" => [water_robot_portfolio, 3, 6]
}

gallery_images = []
project_galleries.each do |name, (html, expected_full, expected_contain)|
  image_tags = html.scan(/<img\b[^>]*>/).select do |tag|
    tag.match?(/\bclass="[^"]*\bgallery-image\b/)
  end
  gallery_images.concat(image_tags)

  full_count = html.scan("gallery-item--full").length
  contain_count = html.scan("gallery-image--contain").length
  assert(full_count == expected_full,
         "#{name} gallery expected #{expected_full} full-width images, found #{full_count}")
  assert(contain_count == expected_contain,
         "#{name} gallery expected #{expected_contain} contained images, found #{contain_count}")
end

assert(gallery_images.length == 55,
       "expected 55 visible project-gallery images, found #{gallery_images.length}")
gallery_images.each_with_index do |tag, index|
  alt_text = tag[/\balt="([^"]*)"/, 1]
  assert(alt_text && !alt_text.strip.empty?,
         "gallery image #{index + 1} has missing or empty alt text")
  assert(tag.include?('loading="lazy"'),
         "gallery image #{index + 1} does not use lazy loading")
  assert(tag.include?('decoding="async"'),
         "gallery image #{index + 1} does not use asynchronous decoding")
end

main_css = read_built("assets/css/main.css")
assert(main_css.include?(".lightbox-overlay{display:none"),
       "lightbox overlay is not hidden by default")
assert(main_css.include?(".lightbox-overlay.active{display:flex"),
       "active lightbox overlay styling is missing")
assert(!main_css.include?("figure .lightbox-overlay"),
       "lightbox overlay styling is incorrectly scoped under figure")
assert(main_css.include?(".project-gallery.half>.gallery-item--full{width:100%}"),
       "full-width project-gallery styling is missing")
assert(main_css.include?(".project-gallery .gallery-image--contain{object-fit:contain"),
       "contained project-gallery styling is missing")
assert(main_css.include?('.page__content mjx-container[display="true"]{display:block;max-width:100%;overflow-x:auto'),
       "narrow-screen display-math overflow protection is missing")
assert(main_css.include?(".home-direction-grid,.home-project-grid,.home-output-list{display:grid"),
       "homepage grid layout styling is missing")
assert(main_css.include?(".home-project-card__media{position:relative;display:flex;flex:0 0 auto;min-height:0;aspect-ratio:4 / 3"),
       "homepage featured-project media styling is missing")
assert(main_css.include?(".home-explore{padding:1.25rem;border-left:4px solid var(--global-link-color)"),
       "homepage Explore callout styling is missing")
assert(main_css.include?(".home-project-grid,.home-output-list{grid-template-columns:repeat(2, minmax(0, 1fr))"),
       "homepage medium-width project grid is missing")
assert(main_css.include?(".home-project-grid{grid-template-columns:repeat(3, minmax(0, 1fr))"),
       "homepage wide desktop project grid is missing")
assert(main_css.include?(".home-section-link{display:inline-flex;min-height:44px"),
       "homepage section links do not provide a sufficient touch target")
assert(main_css.match?(/\.home-explore__links a\.btn(?:,[^{]+)?\{[^}]*display:inline-flex;[^}]*min-height:44px/),
       "homepage Explore buttons do not provide a sufficient touch target")
assert(main_css.include?("@media (prefers-reduced-motion: reduce){.home-project-card"),
       "homepage card motion is not disabled for reduced-motion users")
assert(main_css.include?("background:rgba(127,127,127,0.16)"),
       "navigation interaction background does not preserve theme contrast")

cv_publications = cv.scan(/<article class="archive__item"/).length
assert(cv_publications == 2,
       "expected 2 generated CV publication entries, found #{cv_publications}")

[home, portfolio, cv, publications].each_with_index do |html, page_index|
  html.scan(/<script([^>]*)>(.*?)<\/script>/m).each_with_index do |(attributes, source), script_index|
    next if attributes.include?(" src=") || attributes.include?("application/ld+json")

    extension = attributes.include?('type="module"') ? ".mjs" : ".js"
    Tempfile.create(["site-script", extension]) do |file|
      file.write(CGI.unescapeHTML(source))
      file.flush
      output, status = Open3.capture2e("node", "--check", file.path)
      assert(status.success?,
             "inline script #{script_index} on checked page #{page_index} is invalid: #{output}")
    end
  end
end

puts "Site content checks passed."

# Full-site redesign: preserve the public surface, accessible media, and manuscript links.
all_public_html = [home, portfolio, cv, publications, photography, not_found, wine_publication, deformation_publication] + portfolio_detail_pages.values
all_public_html.each do |html|
  assert(html.scan(/<h1\b/).length == 1, "every public page must have exactly one primary heading")
  assert(html.include?('class="research-shell"'), "public page does not use the shared research layout")
  assert(!html.include?('plotly.min.js') && !html.include?('mermaid.esm'), "unused diagram library loads on a public page")
  assert(html.include?('id="MathJax-script"') == (html == deformation_portfolio), "MathJax must only load where equations need it")
  demo_tags(html).each do |tag|
    %w[controls playsinline].each { |attr| assert(tag.match?(/\b#{attr}\b/), "demo missing #{attr}") }
    expected_preload = [home, portfolio].include?(html) ? 'none' : 'metadata'
    assert(tag.include?(%{preload="#{expected_preload}"}) && tag.include?('poster=') && tag.include?('aria-describedby='), "demo must have the correct preload behavior, a poster and a caption")
    assert(tag.include?('data-autoplay') && tag.match?(/\bmuted\b/) && tag.match?(/\bloop\b/), "demo must use muted viewport loops")
  end
end
portfolio_rows = portfolio.scan(/<article class="project-row(?: project-title-card)?">(.*?)<\/article>/m).flatten
assert(portfolio_rows.length == project_destinations.length + 1 && portfolio.include?('11 projects'), "Portfolio must count every project entry")
assert(portfolio_rows.first.include?(grasp_card_link), "the ongoing GRASP project must be the first Portfolio heading")
# Project affiliations apply to the work described, independently of the
# owner's current school. Wine originated at UCLA and the paper lists SCUT.
project_schools = {
  grasp_route => %w[penn], affordarium_site => %w[penn], stratapose_site => %w[penn],
  "/portfolio/kv-cache-quantization" => %w[scut],
  "/portfolio/deformation-reconstruction" => %w[nd],
  "/portfolio/climbing-hand-exo" => %w[scut],
  "/portfolio/smart-home-terminal" => %w[scut],
  "/portfolio/wine-quality-analysis" => %w[ucla scut],
  "/portfolio/ball-picking-robot" => %w[scut],
  "/portfolio/angkor-bloom" => %w[scut],
  "/portfolio/water-surface-robot" => %w[scut]
}
mark_pattern = %r{<img class="school-mark school-mark--([a-z]+)" src="([^"]+)" alt="[^"]+"}
project_schools.each do |url, codes|
  row = portfolio_rows.find { |html| html.include?(%{<h2><a href="#{url}">}) }
  marks = row && row.scan(mark_pattern)
  assert(marks && marks.map(&:first) == codes, "wrong or missing Portfolio marks for #{url}")
  marks.each { |_code, src| assert(File.file?(File.join(ROOT, "_site", src)), "missing school image: #{src}") }
  next unless url.start_with?("/portfolio/")
  detail = read_built("#{url[1..-1]}.html")
  assert(detail.scan(mark_pattern) == marks, "school marks differ between detail and listing: #{url}")
end
assert(home.scan(mark_pattern).size == 6 && features.first.scan(mark_pattern).map(&:first) == %w[nd],
       "Overview must show Notre Dame on reconstruction and five marks in Robotic Systems")
{
  "affordarium-title" => "penn", "stratapose-title" => "penn",
  "exo-card-title" => "scut", "ball-card-title" => "scut", "robocon-card-title" => "scut"
}.each do |id, code|
  heading = robotics[%r{<h3 id="#{id}">(.*?)</h3>}m, 1]
  assert(heading && heading.scan(mark_pattern).map(&:first) == [code], "wrong or missing Overview institution for #{id}")
end
[home, portfolio, deformation_portfolio].each do |html|
  lab = html[%r{<div class="lab-links">(.*?)</div>}m, 1]
  assert(lab && lab.include?('href="https://www.internetofmatter.org/"') &&
         lab.include?('/images/institutions/internet-of-matter.webp') && lab.include?('Internet of Matter Lab') &&
         lab.include?('href="https://engineering.nd.edu/faculty/tingyu-cheng/"') && lab.include?('Prof. Tingyu Cheng'),
         "the soft-robot project must link to the IoM Lab and advisor")
end

portfolio_sitemap_paths.each do |path|
  assert(portfolio_rows.any? { |row| row.include?(%{<h2><a href="#{path}">}) }, "original Portfolio project missing: #{path}")
end
[affordarium_site, stratapose_site].each do |url|
  assert(portfolio_rows.count { |row| row.include?(%{<h2><a href="#{url}">}) } == 1, "expected one direct Portfolio entry for #{url}")
end
assert(portfolio_teaser_links.first(2).map(&:first) == [affordarium_site, stratapose_site],
       "Portfolio must sort the dated project milestones newest first")
stratapose_role = 'I designed and implemented the block-stacking system for a Franka Panda, from wrist-camera localization to grasp and placement control. I ran the Gazebo simulations, aligned the robot to the target platform, and used camera footage and gripper readings to trace delays on the real arm.'
assert([feature, portfolio].all? { |page| page.include?(stratapose_role) }, "preserve the owner's StrataPose attribution")
assert(deformation_publication.include?('/portfolio/deformation-reconstruction') && wine_publication.include?('/portfolio/wine-quality-analysis'), "publication records must link to project results")
assert(deformation_portfolio.include?('/publication/2026-05-31-deformation-reconstruction') && wine_portfolio.include?('/publication/2025-06-15-wine-quality-ensemble'), "project pages must link to publication records")
%w[46.3 58.9 92.3 122.5 746.2].each do |number|
  assert(wine_portfolio.include?(number) && wine_publication.include?(number), "wine compute time differs between project and publication")
end
assert(home.include?('dialog.showModal()') && home.include?('opener.focus()'), "figure dialog must manage keyboard focus")
puts "Full-site layout and media checks passed."

# The shared visual revision preserves keyboard navigation and progressive media behavior.
all_public_html.each do |html|
  assert(html.include?('class="research-rail"') && html.include?('aria-label="Site pages"'), "narrow profile navigation is missing")
  assert(html.include?('/assets/js/research-motion.js'), "shared motion controller is missing")
  assert(html.include?('data-motion-toggle') && html.include?('/assets/js/site-navigation.js') &&
         html.include?('class="nav-cursor"'), "shared masthead controls are missing")
  signature = html[%r{<a class="masthead-signature" href="/" aria-label="Zilang Chen home">(.*?)</a>}m, 1]
  assert(signature && signature.include?("<title>Zilang</title>") &&
         signature.include?('<clipPath id="zilang-dancing-script">') &&
         signature.include?('clip-path="url(#zilang-dancing-script)"') && signature.include?('<path pathLength="1"'),
         "the masthead must link the handwritten Dancing Script Zilang signature to Overview")
  assert(html.include?('/images/penn-shield.png'), "profile must include the Penn shield")
end
[[home, "stack"], [portfolio, "sign"]].each do |html, scene|
  tag = html.scan(/<video class="panda-loop"[^>]*>/)
  path = "/images/robotics/panda-#{scene}"
  assert(tag.one? && html[%r{<header class="(?:overview-intro|index-header)">.*?</header>}m].include?(tag.first) &&
         tag.first.include?(%Q(data-panda="#{path}")) && tag.first.include?(%Q(poster="#{path}.png")) &&
         %w[muted playsinline loop data-autoplay aria-hidden="true" preload="none"].all? { |attr| tag.first.include?(attr) },
         "missing or unexpected #{scene} header illustration")
  %w[.png -light.mp4 -dark.mp4].each do |suffix|
    assert(File.size?(File.join(ROOT, "_site", path + suffix)), "missing #{scene} illustration asset #{suffix}")
  end
end
(all_public_html - [home, portfolio] + [grasp_page]).each do |html|
  assert(!html.include?("panda-loop"), "the Panda animation belongs only on Overview and Portfolio")
end
%w[deformation-research affordarium stratapose].each do |id|
  assert(home.scan(%{data-film-toggle="#{id}"}).length == 1, "missing or duplicate film control for #{id}")
end
portfolio_films = %w[affordarium-high-basket.mp4 stratapose-robot4-pick-and-place.mp4
                     reconstruction-demo.mp4 exoskeleton-demo.mp4 smart-home/web/demo.mp4 ball-robot/web/demo.mp4 water-robot/web/demo.mp4]
portfolio_films.each { |path| assert(portfolio.include?(%{/#{path}"}), "missing Portfolio film: #{path}") }
assert(demo_tags(portfolio).length == portfolio_films.length, "each Portfolio film must occur once")
assert(deformation_portfolio.include?('reconstruction-offline.webp') && deformation_portfolio.include?('model-training.webp'), "approved slide pipelines are missing")
motion = File.read(File.join(ROOT, '_site', 'assets/js/research-motion.js'))
assert(motion.include?('prefers-reduced-motion') && motion.include?('IntersectionObserver') && motion.include?('state.userPaused'), "preview motion must respect visibility, motion preference and user pause")
puts "Visual refinement checks passed."

# Contact identity and the responsive framework are part of the approved local revision.
all_public_html.each do |html|
  assert(html.include?('data-copy-email="zilang@engineering.upenn.edu"'), "public contact must expose the school email for copying")
  assert(!html.include?('href="mailto:'), "email controls must not navigate to an external mail handler")
  owner_addresses = html.scan(/\b(?:zilang[._-]?chen|chen[._-]?zilang|zilang)@[\w.-]+\.[a-z]{2,}\b/i)
  assert(owner_addresses.all? { |address| address.casecmp("zilang@engineering.upenn.edu").zero? },
         "owner contact must use the public school email")
  assert(!html.include?('陈梓浪'), "Chinese name remains in the public page")
end
assert(kv_cache_portfolio.include?('id="kv-pipeline"') && kv_cache_portfolio.include?('Fixed artifacts'), "responsive KV pipeline is missing")
assert(kv_cache_portfolio.include?('Model weights stay unchanged'), "calibration must not imply model training")
assert(kv_cache_portfolio.include?('Original technical framework'), "original scientific framework must remain available")
puts "Design polish and contact checks passed."

# One continuous collection with city-level locations replaces annual/Galaxy views.
photo_items = photo_albums.flat_map { |album| album.fetch('photos') }
assert(!photography.match?(/no locations? recorded|photo-unlocated-label/i), "individual photographs must not carry missing-location boilerplate")
assert(!photo_items.empty?, "photography collection must contain actual photos")
ids = photo_items.map { |item| item.fetch('id') }
assert(ids.uniq.length == ids.length, "duplicate photograph IDs")
displayed_urls = photography.scan(/<a\b[^>]*href="([^"]+)"[^>]*data-lightbox="gallery"/).flatten
assert(displayed_urls == photo_items.map { |item| item.fetch('url') }, "single-page gallery omits, duplicates or reorders photographs")
assert(photography.include?('id="photo-map"') && photography.include?('data-photo-album') && photography.include?('data-unlocated'), "map, accessible gallery and unlocated filter must remain available")
assert(!photography.include?('photo-galaxy.js') && !photography.include?('Pause motion') && !photography.include?('class="album-cover"'), "retired Galaxy/annual entry UI remains")
assert(photography.include?('visiblePhotoLinks()'), "lightbox must navigate only the selected photographs")
locations = JSON.parse(File.read(File.join(ROOT, '_data/photo_locations.json')))
catalog = JSON.parse(File.read(File.join(ROOT, '_data/photo_places.json')))
assert(catalog.fetch('accuracy') == 'city_or_area', "map accuracy must remain city/area level")
places = catalog.fetch('places')
assert(places.map { |place| place.fetch('id') }.uniq.length == places.length, "duplicate city IDs")
place_ids = places.map { |place| place.fetch('id') }
places.each do |place|
  assert(place.keys.sort == %w[country id latitude longitude name source], "unexpected city metadata")
  lat, lon = place.values_at('latitude', 'longitude')
  assert(lat.is_a?(Numeric) && lon.is_a?(Numeric) && lat.finite? && lon.finite? && lat.abs <= 90 && lon.abs <= 180 && [lat, lon] != [0, 0], "invalid city representative")
  assert(lat.round(2) == lat && lon.round(2) == lon, "city representatives must not contain fine coordinates")
  assert(!place.fetch('name').empty? && place.fetch('source').start_with?('https://www.geonames.org/'), "city representative needs a public source")
end
assert(locations.map { |row| row.fetch('id') }.uniq.length == locations.length, "duplicate location IDs")
locations.each do |row|
  assert(row.keys.sort == %w[id place_id], "photo-specific GPS must never be published")
  assert(ids.include?(row.fetch('id')) && place_ids.include?(row.fetch('place_id')), "unknown photograph or city")
end
embedded_locations = photography[/<script type="application\/json" id="photo-location-data">(.*?)<\/script>/m, 1]
embedded_places = photography[/<script type="application\/json" id="photo-place-data">(.*?)<\/script>/m, 1]
assert(embedded_locations && JSON.parse(embedded_locations) == locations, "rendered map must use city assignments only")
assert(embedded_places && JSON.parse(embedded_places) == places, "rendered cities differ from reviewed catalog")
assert(!photography.include?('A photographic journal, near and far.'), "removed photography tagline reappeared")
photo_albums.each_with_index do |album, index|
  html = photo_album_html[index]
  assert(html.include?("/photography/?year=#{album.fetch('year')}"), "legacy annual URL must preserve the year on the single page")
  assert(!html.include?('photo-galaxy.js') && !html.include?('data-lightbox="gallery"'), "old annual route must redirect without another gallery")
  assert(album.fetch('photos').sum { |item| File.size(File.join(ROOT, '_site', item.fetch('thumbnail'))) } < 2 * 1024 * 1024, "map thumbnail budget exceeded")
  album.fetch('photos').each do |item|
    assert(File.file?(File.join(ROOT, '_site', item.fetch('url'))), "missing photography derivative")
    assert(File.file?(File.join(ROOT, '_site', item.fetch('thumbnail'))), "missing map thumbnail")
    assert(item.fetch('alt').length > 12 && photography.include?(CGI.escapeHTML(item.fetch('alt'))), "photograph needs descriptive alt text")
    assert(!item.key?('source') && !item.key?('sha256') && !item.key?('gps'), "private source metadata leaked into photo data")
    assert(!item.key?('date') || item.fetch('date').start_with?(album.fetch('year')), "photograph date does not match its year")
  end
end
%w[assets/lib/leaflet/leaflet.js assets/lib/leaflet/leaflet.css assets/lib/leaflet/LICENSE assets/lib/leaflet-markercluster/leaflet.markercluster.js assets/lib/leaflet-markercluster/MarkerCluster.css assets/lib/leaflet-markercluster/LICENSE assets/js/photo-map.js].each do |asset|
  assert(File.file?(File.join(ROOT, '_site', asset)), "missing local map dependency: #{asset}")
end
assert(photography.include?('/assets/js/photo-map.js') && !home.include?('/assets/js/photo-map.js') && !cv.include?('/assets/lib/leaflet/'), "map dependencies must be scoped to Photography")
# A GPU is optional. The city selector and globe enhance the existing map and gallery.
%w[orbit-renderer photo-orbit].each do |script|
  src = "/assets/js/#{script}.js"
  assert(photography.include?(src) && (all_public_html - [photography]).none? { |html| html.include?(src) },
         "globe code must be scoped to Photography")
  assert(File.size?(File.join(ROOT, '_site', src)), "missing globe module #{script}")
end
%w[day.jpg night.jpg water.jpg clouds.jpg sky.jpg galactic.webp planets.jpg spiral.webp opening.webp CREDITS.txt].each do |name|
  assert(File.size?(File.join(ROOT, '_site/images/orbit', name)), "missing orbit resource #{name}")
end
assert(photography.include?('aria-label="Choose a location"') && photography.include?('data-show-globe') &&
       photography.include?('data-orbit="skip"') && photography.include?('data-orbit="replay"') &&
       photography.include?('data-orbit="map"'), "globe, alternative map and intro controls must remain available")
assert(photography.include?('<dialog class="orbit-film"') && photography.include?('method="dialog"') &&
       photography.include?('/images/orbit/opening.webp') && !home.include?('/images/orbit/opening.webp'),
       "the fullscreen Photography opener needs an early exit and a page-specific poster")
assert(photography.include?('id="place-finder"') && photography.include?('aria-label="Search by city or country"') &&
       photography.match?(/class="atlas-views".*?data-orbit="map".*?data-show-globe/m) &&
       !photography.include?('Return to globe'), "Photography needs the searchable picker and persistent Map / Globe controls")
assert(photography.include?('data-atlas="/images/atlas/"') && photography.include?('class="map-shelf"'),
       "Photography should expose its relief layer and mobile place strip")
%w[daylight twilight].each do |name|
  layer = File.join(ROOT, '_site/images/atlas', "#{name}.webp")
  assert(File.size?(layer) && File.binread(layer, 12).end_with?('WEBP'), "missing or invalid relief layer #{name}")
end
opener = photography[/<dialog class="orbit-film".*?<script>(.*?)<\/script>/m, 1]
assert(opener && opener.include?('film.showModal()') && !opener.include?('//'),
       "Pages collapses inline scripts to one line, so the Photography opener cannot use line comments")
puts "Single-page photography checks passed (#{photo_items.length} photographs, #{locations.length} city/area assignments)."
