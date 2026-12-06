# Studio loads skill instructions as Markdown data. Their YAML front matter
# would otherwise cause Jekyll to turn each SKILL.md into an HTML page.
Jekyll::Hooks.register :site, :post_read do |site|
  site.pages.delete_if do |page|
    next false unless page.path.match?(%r{\Ajs/architecture-studio/skills/[a-z0-9-]+/SKILL\.md\z})

    site.static_files << Jekyll::StaticFile.new(site, site.source, File.dirname(page.path), page.name)
    true
  end
end
