import antfu from '@antfu/eslint-config'

export default antfu({
  type: 'app',
  pnpm: true,
  antislop: true,
  ignores: ['**/*.html', '**/*.css', '**/*.wgsl'],
})
