source 'https://rubygems.org'

gem 'jekyll', '~> 4.3'
gem 'webrick', '~> 1.8' # Required for Ruby 3+

group :jekyll_plugins do
  gem 'jekyll-paginate'
  gem 'jekyll-seo-tag'
  gem 'jekyll-sitemap'
end

# No Windows, o Jekyll precisa do tzinfo para resolver o fuso horário (timezone no _config.yml).
# No Linux (Cloudflare Pages) as zonas horárias do sistema são usadas, por isso fica limitado a Windows.
gem 'tzinfo-data', platforms: %i[mingw mswin x64_mingw jruby]
