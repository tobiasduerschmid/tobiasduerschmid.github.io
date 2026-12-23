# frozen_string_literal: true

require 'digest'
require 'json'

module StakeholderInterviews
  class Generator < Jekyll::Generator
    safe true
    priority :low
    SLUG = /\A[a-z0-9]+(?:-[a-z0-9]+)*\z/
    LIVING_PAINTINGS = '/assets/stakeholder-interviews/scenes/living'

    def generate(site)
      directory = site.in_source_dir('_data', 'stakeholder_interviews')
      Dir.glob(File.join(directory, '*.yml')).sort.each do |file|
        id = File.basename(file, '.yml')
        # Validate the actual filename. Jekyll normalizes punctuation in site.data keys.
        unless SLUG.match?(id)
          raise Jekyll::Errors::FatalException, "#{file}: use lowercase words or digits separated by hyphens"
        end
        scenario = site.data.fetch('stakeholder_interviews').fetch(id)
        unless scenario.is_a?(Hash) && scenario['id'] == id
          raise Jekyll::Errors::FatalException, "#{file}: scenario id must match the filename '#{id}'"
        end
        validate_scenery(site, id, scenario['scene'])
        scenario.fetch('stakeholders').each do |person|
          validate_scenery(site, "#{id}/#{person['id']}", person['scene'])
          validate_image(site, id, "#{person['id']} portrait", person['portrait']) if person.key?('portrait')
          validate_character(site, "#{id}/#{person['id']}", person['character']) if person.key?('character')
        end
        validate_opening(id, scenario) if scenario.key?('opening')
        validate_music(site, id, scenario) if scenario.key?('music')
        emit_interview(site, id, scenario)
      end
    end

    private

    def validate_music(site, id, scenario)
      tracks = scenario['music']
      unless tracks.is_a?(Hash) && !tracks.empty?
        raise Jekyll::Errors::FatalException, "#{id}: music must map scene IDs to MP3 files"
      end

      scenes = scenario.fetch('stakeholders').map { |person| person.fetch('id') }
      scenes << 'opening' if scenario['opening']
      tracks.each do |scene, path|
        unless scenes.include?(scene)
          raise Jekyll::Errors::FatalException, "#{id}/#{scene}: unknown music scene"
        end
        unless path.is_a?(String) && path.match?(%r{\A/(?:[\w-]+/)*[\w-]+\.mp3\z}) &&
               File.file?(site.in_source_dir(path)) && File.size?(site.in_source_dir(path))
          raise Jekyll::Errors::FatalException, "#{id}/#{scene}: music must name an existing local MP3"
        end
      end
    end

    def validate_opening(id, scenario)
      opening = scenario['opening']
      unless opening.is_a?(Hash) && opening['voice'].is_a?(String) && SLUG.match?(opening['voice']) &&
             opening['beats'].is_a?(Array) && !opening['beats'].empty?
        raise Jekyll::Errors::FatalException, "#{id}: opening needs a voice and a nonempty list of beats"
      end
      if scenario.fetch('stakeholders').any? { |person| person['id'] == 'opening' }
        raise Jekyll::Errors::FatalException, "#{id}: opening is reserved for the narrated introduction"
      end
      seen = {}
      opening['beats'].each_with_index do |beat, index|
        unless beat.is_a?(Hash) && beat['id'].is_a?(String) && SLUG.match?(beat['id']) && !seen[beat['id']] &&
               %w[title text].all? { |key| beat[key].is_a?(String) && !beat[key].strip.empty? } &&
               (!beat.key?('view') || %w[wide desk stage tabletop].include?(beat['view']))
          raise Jekyll::Errors::FatalException, "#{id}: opening beat #{index + 1} needs a unique ID, title, text and valid view"
        end
        if beat.key?('focus')
          focus = beat['focus']
          unless focus.is_a?(Array) && focus.length == 2 && focus.all? { |v| v.is_a?(Numeric) && v.between?(0, 100) }
            raise Jekyll::Errors::FatalException, "#{id}: opening beat #{index + 1} needs two focus percentages between 0 and 100"
          end
        end
        if beat.key?('setting') && !scenario.fetch('stakeholders').any? { |person| person['id'] == beat['setting'] && person.dig('scene', 'backdrop') }
          raise Jekyll::Errors::FatalException, "#{id}: opening beat #{index + 1} needs a stakeholder setting with a backdrop"
        end
        seen[beat['id']] = true
      end
    end

    def validate_scenery(site, id, scene)
      return if scene.nil?
      unless scene.is_a?(Hash)
        raise Jekyll::Errors::FatalException, "#{id}: scene must contain a location or backdrop"
      end
      if scene.key?('location') && (!scene['location'].is_a?(String) || scene['location'].strip.empty?)
        raise Jekyll::Errors::FatalException, "#{id}: scene location must be nonempty text"
      end
      validate_image(site, id, 'backdrop', scene['backdrop']) unless scene['backdrop'].nil?
      validate_image(site, id, 'fallback', scene['fallback']) if scene.key?('fallback')
    end

    # A stakeholder cast with `character` is drawn from a sheet in _data/stakeholder_cast.
    # The browser checks the sheet's contents (cast.mjs). Its pictures must exist here.
    def validate_character(site, id, name)
      sheet = site.data.dig('stakeholder_cast', name) if name.is_a?(String) && SLUG.match?(name)
      unless sheet.is_a?(Hash)
        raise Jekyll::Errors::FatalException, "#{id}: character must name a sheet in _data/stakeholder_cast: #{name}"
      end
      validate_image(site, id, "#{name} thumbnail", sheet['thumbnail']) if sheet.key?('thumbnail')
      validate_image(site, id, "#{name} portrait", sheet.dig('portrait', 'image')) if sheet.key?('portrait')
    end

    def validate_image(site, id, label, path)
      if !path.is_a?(String) || !path.start_with?('/') || path.start_with?('//') ||
         path.split('/').include?('..') || !File.file?(site.in_source_dir(path))
        raise Jekyll::Errors::FatalException, "#{id}: #{label} must name an existing image on this site: #{path}"
      end
    end

    def emit_interview(site, id, scenario)
      directory = "SEBook/interviews/#{id}"
      artwork = opening_artwork(site, id, scenario)
      scenes = [scenario['scene']] + scenario.fetch('stakeholders').map { |person| person['scene'] }
      backdrops = scenes.compact.filter_map { |scene| scene['backdrop'] }.uniq
      motion = scenery_layers(site, backdrops, 'motion', '.svg')
      underlays = scenery_layers(site, backdrops, 'underlays', '.webp')
      animated_backdrops = motion.keys.select do |path|
        path.end_with?('.svg') && File.foreach(site.in_source_dir(path)).any? { |line| line.include?('id="in-motion"') }
      end
      artwork.each_value { |shot| motion[shot['directory']] = shot['motion'] if shot['motion'] }
      interview = Jekyll::PageWithoutAFile.new(site, site.source, directory, 'index.html')
      interview.content = ''
      interview.data.merge!('layout' => 'stakeholder-interview', 'title' => scenario.fetch('title'),
                            'description' => scenario.fetch('brief'), 'interview_id' => id,
                            'stakeholder_interview' => true, 'scenery_layers' => motion, 'animated_backdrops' => animated_backdrops,
                            'opening_artwork' => artwork, 'scene_underlays' => underlays,
                            'interview_backdrops' => backdrops | underlays.values,
                            'permalink' => "/#{directory}/", 'regenerate' => true)
      payload = Jekyll::PageWithoutAFile.new(site, site.source, directory, 'scenario.json')
      payload.data.merge!('layout' => nil, 'render_with_liquid' => false, 'sitemap' => false, 'regenerate' => true)
      manifest = site.data.dig('stakeholder_interview_audio', id)
      clips = current_clips(site, scenario, manifest)
      interview_data = { 'scenario' => scenario, 'clips' => clips }
      # Only the character sheets and lighting rigs this scenario uses travel with it.
      characters = scenario.fetch('stakeholders').filter_map { |person| person['character'] }.uniq
      interview_data['cast'] = site.data.fetch('stakeholder_cast', {}).slice(*characters) unless characters.empty?
      rigs = scenes.compact.filter_map { |scene| scene['lighting'] }.grep(String).uniq
      lighting = (site.data['stakeholder_lighting'] || {}).slice(*rigs)
      interview_data['lighting'] = lighting unless lighting.empty?
      # Sentence starts drive the captions. Word times let a face follow the voice.
      %w[sentences words rhythm].each do |timing|
        timings = manifest[timing] if manifest.is_a?(Hash)
        interview_data[timing] = timings.slice(*clips.values) if timings.is_a?(Hash)
      end
      payload.content = JSON.generate(interview_data)
      site.pages.push(interview, payload)
    end

    # The still and its transparent motion plate share one drawing coordinate system.
    def opening_artwork(site, id, scenario)
      Array(scenario.dig('opening', 'beats')).each_with_object({}) do |beat, shots|
        next unless beat.key?('artwork')
        url = beat['artwork']
        unless url.is_a?(String) && url.match?(%r{\A/(?:[\w-]+/)*[\w-]+\z}) && File.directory?(site.in_source_dir(url))
          raise Jekyll::Errors::FatalException, "#{id}/#{beat['id']}: opening artwork must name a local directory"
        end
        still = File.file?(site.in_source_dir(url, '3840.webp')) ? '3840.webp' : 'vector.svg'
        shot = { 'directory' => url, 'still' => "#{url}/#{still}" }
        validate_image(site, "#{id}/#{beat['id']}", 'opening artwork', shot['still'])
        shot['large'] = "#{url}/6400.webp" if still == '3840.webp' && File.file?(site.in_source_dir(url, '6400.webp'))
        shot['fallback'] = "#{url}/vector.svg" if still != 'vector.svg' && File.file?(site.in_source_dir(url, 'vector.svg'))
        shot['motion'] = "#{url}/motion.svg" if File.file?(site.in_source_dir(url, 'motion.svg'))
        living = "#{LIVING_PAINTINGS}/#{File.basename(url)}"
        shot['living'] = living if still == '3840.webp' && File.directory?(site.in_source_dir(living))
        shots[beat.fetch('id')] = shot
      end
    end

    # Companion images share the vector set's coordinate system and framing.
    def scenery_layers(site, backdrops, directory, extension)
      backdrops.each_with_object({}) do |backdrop, layers|
        next unless File.extname(backdrop) == '.svg'
        layer = File.join(File.dirname(backdrop), directory, File.basename(backdrop, '.svg') + extension)
        layers[backdrop] = layer if File.file?(site.in_source_dir(layer))
      end
    end

    def each_line(scenario, student_voices, prompts)
      if (opening = scenario['opening'])
        opening.fetch('beats').each { |beat| yield "opening/#{beat.fetch('id')}", opening.fetch('voice'), beat.fetch('text') }
      end
      prompts.each do |id, label|
        student_voices.each { |voice| yield "student/#{voice}/#{id}", voice, label }
      end
      scenario.fetch('stakeholders').each do |person|
        id = person.fetch('id')
        voice = person.fetch('voice')
        yield "#{id}/intro", voice, person.fetch('intro')
        person.fetch('turns').each do |turn|
          turn_id = turn.fetch('id')
          yield "#{id}/#{turn_id}", voice, turn.fetch('reply')
          student_voices.each do |student_voice|
            yield "student/#{student_voice}/#{turn_id}", student_voice, turn.fetch('label')
          end
        end
      end
    end

    # A renamed question can keep its stakeholder reply. Each recording is checked
    # independently against the exact words and voice that the captions describe.
    def current_clips(site, scenario, manifest)
      clips = {}
      return clips unless manifest.is_a?(Hash) && manifest['version'] == 1

      directory = site.in_source_dir('assets', 'stakeholder-interviews', 'speech')
      student_voices = site.data.fetch('interview_student_voices').map { |voice| voice.fetch('id') }
      each_line(scenario, student_voices, site.data.fetch('interview_prompts')) do |key, voice, words|
        name = manifest.dig('clips', key)
        next unless name.is_a?(String) && name.match?(/\A[0-9a-f]{64}\.mp3\z/)
        next unless Digest::SHA256.hexdigest("#{voice}\n#{words}") == manifest.dig('sources', key)

        path = File.join(directory, name)
        clips[key] = name if File.file?(path) && File.size?(path)
      end
      clips
    end
  end
end
