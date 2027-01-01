Pod::Spec.new do |s|
  s.name = 'BoardLab'
  s.version = '0.1.0'
  s.summary = 'Board feedback'
  s.license = 'MIT'
  s.author = 'Ordinary Puzzles'
  s.homepage = 'https://ordinarypuzzles.com/'
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.source = { git: 'https://github.com/mmazzarolo/ordinary-puzzles-app.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
