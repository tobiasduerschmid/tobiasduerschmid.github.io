# frozen_string_literal: true

# WEBrick 1.9.2 treats a matching If-Range as a reason to send an empty 304.
# For a cached audio seek it selects partial (206) or full (200) content.
module StargazerAudioRanges
  def not_modified?(request, response, mtime, etag)
    validator = request['if-range']
    return super unless validator && request['range'] && @config[:JekyllOptions]
    return super unless request.path.start_with?('/assets/voidbound/') &&
                        request.path.end_with?('.mp3', '.m4a')

    # Compare the exact validators the server sent, including HTTP date precision.
    request.header.delete('if-range')
    request.header.delete('range') unless validator == etag || validator == mtime.httpdate
    super
  end
end

Jekyll::Hooks.register :site, :after_init do |site|
  next unless site.config['serving']

  require 'webrick'
  WEBrick::HTTPServlet::DefaultFileHandler.prepend(StargazerAudioRanges)
end
