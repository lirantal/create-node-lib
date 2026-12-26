const path = require('path')
const sao = require('sao')
const fs = require('fs')
const os = require('os')
const { spawnSync } = require('child_process')
// Mock process launches so these tests never install packages.
const childProcess = require('child_process') // eslint-disable-line security/detect-child-process

const template = path.join(__dirname, '..')

describe('all the template files are accountable for', () => {
  test.each(['npm', 'pnpm'])(
    'Generated %s release workflow matches Changesets CLI and package scripts',
    async (npmClient) => {
      const stream = await sao.mock({ generator: template }, { npmClient })
      const pkg = JSON.parse(await stream.readFile('package.json'))
      const workflow = await stream.readFile('.github/workflows/release.yml')

      expect(pkg.devDependencies['@changesets/cli']).toBe('^3.0.3')
      expect(pkg.devDependencies.prettier).toBe('3.8.3')
      expect(workflow).toContain(
        'changesets/action@ae32849d5ba541f9ae29e40e22a623bc13562f51 # v2.1.2'
      )
      expect(workflow).toContain(`publish-script: ${npmClient} run release`)
      expect(workflow).toContain(`version-script: ${npmClient} run version`)
      expect(workflow).toContain('commit-message: "chore: new release"')
      expect(workflow).toContain('pr-title: "chore: new release candidate"')
      expect(workflow).not.toMatch(/^\s+(publish|version|commit|title):/m)
      expect(pkg.scripts.version).toBe('changeset version')
      expect(pkg.scripts.release).toBe('changeset publish')
    }
  )

  test('generator contains github templates', async () => {
    jest.setTimeout(15000)
    const stream = await sao.mock({ generator: template })
    expect(stream.fileList).toContain('.github/ISSUE_TEMPLATE.md')
    expect(stream.fileList).toContain('.github/ISSUE_TEMPLATE/1-bug-report.yml')
    expect(stream.fileList).toContain('.github/ISSUE_TEMPLATE/2-feature-request.yml')
    expect(stream.fileList).toContain('.github/ISSUE_TEMPLATE/3-help.md')
    expect(stream.fileList).toContain('.github/PULL_REQUEST_TEMPLATE.md')
    expect(stream.fileList).toContain('.github/CODE_OF_CONDUCT.md')
    expect(stream.fileList).toContain('CONTRIBUTING.md')
  })

  test('generator contains project files', async () => {
    const stream = await sao.mock(
      { generator: template },
      {
        features: ['linter'],
        linterConfig: 'xo'
      }
    )

    expect(stream.fileList).toContain('.gitignore')
    expect(stream.fileList).toContain('pnpm-workspace.yaml')
    expect(stream.fileList).not.toContain('.npmrc')
    expect(stream.fileList).not.toContain('npmrc')
    expect(stream.fileList).not.toContain('.github/scripts/setup-npm.sh')
    expect(stream.fileList).toContain('.prettierignore')
    expect(stream.fileList).toContain('.prettierrc.json')
    expect(stream.fileList).toContain('.github/workflows/ci.yml')
    expect(stream.fileList).toContain('LICENSE')
    expect(stream.fileList).toContain('README.md')
    expect(stream.fileList).toContain('__tests__/app.test.ts')
    expect(stream.fileList).toContain('package.json')
    expect(stream.fileList).toContain('apm.yml')
  })

  test('Generator input creates a valid package.json file', async () => {
    const mockProjectName = 'acme'
    const mockProjectAuthor = 'Alice in Chains'
    const mockProjectDescription = 'hello'
    const mockProjectKeywords = ['kw1, kw2']
    const mockUsername = 'alice'
    const mockUserEmail = 'alice@inchains.com'
    const mockProjectRepository = 'https://www.github.com/alice/inchains.git'

    const stream = await sao.mock(
      { generator: template },
      {
        keywords: [mockProjectKeywords],
        projectName: mockProjectName,
        description: mockProjectDescription,
        author: mockProjectAuthor,
        username: mockUsername,
        email: mockUserEmail,
        projectRepository: mockProjectRepository
      }
    )

    const pkg = JSON.parse(await stream.readFile('package.json'))
    const apmYaml = await stream.readFile('apm.yml')
    expect(apmYaml).toContain(`name: "${mockProjectName}"`)
    expect(apmYaml).toContain(`description: "${mockProjectDescription}"`)
    expect(apmYaml).toContain(`author: "${mockProjectAuthor}"`)

    expect(pkg.name).toBe(mockProjectName)
    expect(pkg.description).toBe(mockProjectDescription)
    expect(pkg.author.name).toBe(mockProjectAuthor)
    expect(pkg.author.email).toBe(mockUserEmail)
    expect(pkg.homepage).toBe(mockProjectRepository)
    expect(pkg.keywords).toEqual(mockProjectKeywords)
    expect(pkg.engines.pnpm).toBe('>=11.0.0')
    expect(pkg.engines.pnpm).not.toBe('>=10.26.0')
    expect(pkg.engines.npm).toBeUndefined()
    expect(pkg.packageManager).toBe('pnpm@12.9.0')
    expect(pkg.devEngines).toEqual({
      packageManager: {
        name: 'pnpm',
        version: '>=11.0.0',
        onFail: 'download'
      }
    })
    expect(pkg.scripts.lint).toBe('eslint . && pnpm run lint:markdown')
    expect(pkg.scripts['lint:lockfile']).toBeUndefined()
  })

  test('Generator configures ESM CLI bin and split tsdown builds', async () => {
    const stream = await sao.mock({ generator: template })

    const pkg = JSON.parse(await stream.readFile('package.json'))
    const tsdownConfig = await stream.readFile('tsdown.config.ts')

    expect(pkg.bin[pkg.name]).toBe('./dist/bin/cli.mjs')
    expect(tsdownConfig).toContain('cjsDefault: true')
    expect(tsdownConfig).toContain('fixedExtension: true')
    expect(tsdownConfig).toContain('export default defineConfig([')
    expect(tsdownConfig).toMatch(
      /entry: 'src\/main\.ts'[\s\S]*format: \['cjs', 'esm'\][\s\S]*dts: true[\s\S]*outDir: 'dist\/'[\s\S]*clean: true/
    )
    expect(tsdownConfig).toMatch(
      /entry: 'src\/bin\/cli\.ts'[\s\S]*format: \['esm'\][\s\S]*dts: false[\s\S]*outDir: 'dist\/bin\/'[\s\S]*clean: false/
    )
  })

  test('Generator markdownlint config allows repeated non-sibling headings', async () => {
    const stream = await sao.mock({ generator: template })
    const markdownlintConfig = await stream.readFile('.github/.markdownlint.yml')

    expect(markdownlintConfig).toContain('MD024:')
    expect(markdownlintConfig).toContain('siblings_only: true')
  })

  /* eslint-disable security/detect-non-literal-fs-filename -- Fixed fixture paths are confined to a fresh temporary directory. */
  test.each(['npm', 'pnpm'])(
    'Generated %s Markdown commands ignore dependencies but still lint workspace docs',
    async (npmClient) => {
      const stream = await sao.mock({ generator: template }, { npmClient })
      const pkg = JSON.parse(await stream.readFile('package.json'))
      const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'create-node-lib-markdown-'))
      const cli = require.resolve('markdownlint-cli/markdownlint.js')
      const invalidMarkdown = `${'word '.repeat(220).trim()}\n`
      const dependencyFiles = [
        'node_modules/dependency/README.md',
        'packages/workspace/node_modules/dependency/README.md',
        'node_modules/.pnpm/dependency/node_modules/dependency/README.md'
      ]
      const writeFile = (name, content) => {
        fs.mkdirSync(path.dirname(path.join(cwd, name)), { recursive: true })
        fs.writeFileSync(path.join(cwd, name), content)
      }

      try {
        writeFile('.github/.markdownlint.yml', await stream.readFile('.github/.markdownlint.yml'))
        dependencyFiles.forEach((name) => writeFile(name, invalidMarkdown))
        for (const script of ['lint:markdown', 'lint:markdown:fix']) {
          writeFile('packages/workspace/README.md', '# Workspace\n')
          const args = pkg.scripts[script]
            .match(/'[^']*'|\S+/g)
            .slice(1)
            .map((arg) => (arg.startsWith("'") ? arg.slice(1, -1) : arg))
          const run = () => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' })
          const dependenciesOnly = run()
          expect(dependenciesOnly.stderr).toBe('')
          expect(dependenciesOnly.status).toBe(0)
          dependencyFiles.forEach((name) =>
            expect(fs.readFileSync(path.join(cwd, name), 'utf8')).toBe(invalidMarkdown)
          )

          writeFile('packages/workspace/README.md', invalidMarkdown)
          const projectError = run()
          expect(projectError.status).toBe(1)
          expect(projectError.stderr).toContain('packages/workspace/README.md')
        }
      } finally {
        fs.rmSync(cwd, { recursive: true, force: true })
      }
    }
  )
  /* eslint-enable security/detect-non-literal-fs-filename */

  test('Generator includes only pnpm configuration when pnpm is selected', async () => {
    const stream = await sao.mock(
      { generator: template },
      {
        npmClient: 'pnpm'
      }
    )

    expect(stream.fileList).toContain('pnpm-workspace.yaml')
    expect(stream.fileList).not.toContain('.npmrc')
    expect(stream.fileList).not.toContain('npmrc')
    expect(stream.fileList).not.toContain('.github/scripts/setup-npm.sh')
  })

  test('Generator excludes pnpm-workspace.yaml when npm is selected', async () => {
    const stream = await sao.mock(
      { generator: template },
      {
        npmClient: 'npm'
      }
    )

    expect(stream.fileList).not.toContain('pnpm-workspace.yaml')
  })

  test('Generator input creates correct package.json scripts with npm as client', async () => {
    const stream = await sao.mock(
      { generator: template },
      {
        npmClient: 'npm'
      }
    )

    const pkg = JSON.parse(await stream.readFile('package.json'))
    expect(pkg.scripts.lint).toBe('eslint . && npm run lint:markdown')
    expect(pkg.scripts['lint:lockfile']).toBeUndefined()
    expect(pkg.engines.npm).toBe('>=11.10.0')
    expect(pkg.engines.pnpm).toBeUndefined()
    expect(pkg.packageManager).toBe('npm@11.21.0')
    expect(pkg.devEngines).toBeUndefined()
  })

  test.each(['npm', 'pnpm'])(
    'Generated %s workflows consume the manifest pin',
    async (npmClient) => {
      const stream = await sao.mock({ generator: template }, { npmClient })
      const pkg = JSON.parse(await stream.readFile('package.json'))
      expect(pkg.packageManager.split('@')[0]).toBe(npmClient)
      expect(pkg.packageManager.split('@')[1]).toMatch(/^[0-9]+\.[0-9]+\.[0-9]+$/)
      if (npmClient === 'pnpm') {
        expect(pkg.devEngines).toEqual({
          packageManager: {
            name: 'pnpm',
            version: '>=11.0.0',
            onFail: 'download'
          }
        })
      } else {
        expect(pkg.devEngines).toBeUndefined()
      }
      for (const file of ['ci', 'release', 'markdown-lint']) {
        const workflow = await stream.readFile(`.github/workflows/${file}.yml`)
        if (npmClient === 'npm') {
          expect(workflow).toContain('bash .github/scripts/setup-npm.sh')
        } else {
          expect(workflow).toContain('pnpm/action-setup@')
          expect(workflow).not.toContain('setup-npm.sh')
          expect(workflow).not.toMatch(/version: (latest|12\\.)/)
        }
      }
      if (npmClient === 'pnpm') {
        expect(await stream.readFile('pnpm-workspace.yaml')).toContain('minimumReleaseAge: 43200')
      } else {
        expect(await stream.readFile('.npmrc')).toContain('min-release-age=30')
        expect(await stream.readFile('.github/scripts/setup-npm.sh')).toContain('--userconfig')
      }
    }
  )

  test('Generator creates package.json with prepare script for husky', async () => {
    const stream = await sao.mock({ generator: template })
    const pkg = JSON.parse(await stream.readFile('package.json'))
    expect(pkg.scripts.prepare).toBe('husky')
  })

  test('Generator creates package-manager aware husky hooks', async () => {
    const pnpmStream = await sao.mock(
      { generator: template },
      {
        npmClient: 'pnpm'
      }
    )
    const npmStream = await sao.mock(
      { generator: template },
      {
        npmClient: 'npm'
      }
    )

    expect(await pnpmStream.readFile('.husky/commit-msg')).toBe(
      'pnpm exec validate-conventional-commit < "$1"\n'
    )
    expect(await pnpmStream.readFile('.husky/pre-commit')).toBe('pnpm exec lint-staged\n')
    expect(await npmStream.readFile('.husky/commit-msg')).toBe(
      'npm exec validate-conventional-commit < "$1"\n'
    )
    expect(await npmStream.readFile('.husky/pre-commit')).toBe('npm exec lint-staged\n')
  })

  test('Generator creates changeset config.json file', async () => {
    const stream = await sao.mock({ generator: template })
    expect(stream.fileList).toContain('.changeset/config.json')
  })

  test('Generator creates changeset config with correct repo from projectRepository', async () => {
    const mockProjectRepository = 'https://github.com/alice/wonderland'

    const stream = await sao.mock(
      { generator: template },
      {
        projectRepository: mockProjectRepository
      }
    )

    const changesetConfig = JSON.parse(await stream.readFile('.changeset/config.json'))
    expect(changesetConfig.changelog[1].repo).toBe('alice/wonderland')
    expect(changesetConfig.$schema).toBe('https://unpkg.com/@changesets/config/schema.json')
    expect(changesetConfig.access).toBe('public')
    expect(changesetConfig.baseBranch).toBe('main')
  })

  test('Generator creates changeset config with repo extracted from .git URL', async () => {
    const mockProjectRepository = 'https://github.com/bob/project.git'

    const stream = await sao.mock(
      { generator: template },
      {
        projectRepository: mockProjectRepository
      }
    )

    const changesetConfig = JSON.parse(await stream.readFile('.changeset/config.json'))
    expect(changesetConfig.changelog[1].repo).toBe('bob/project')
  })

  test('Generator handles URL with trailing slash', async () => {
    const mockProjectRepository = 'https://github.com/user/repo/'

    const stream = await sao.mock(
      { generator: template },
      {
        projectRepository: mockProjectRepository
      }
    )

    const changesetConfig = JSON.parse(await stream.readFile('.changeset/config.json'))
    expect(changesetConfig.changelog[1].repo).toBe('user/repo')
  })

  test('Generator handles empty projectRepository gracefully', async () => {
    const stream = await sao.mock(
      { generator: template },
      {
        projectRepository: ''
      }
    )

    const changesetConfig = JSON.parse(await stream.readFile('.changeset/config.json'))
    expect(changesetConfig.changelog[1].repo).toBe('')
  })
})

describe('package-manager setup during generation', () => {
  afterEach(() => jest.restoreAllMocks())

  function context(npmClient) {
    return {
      outDir: '/tmp/create-node-lib-pin-test',
      answers: { npmClient },
      npmInstall: jest.fn().mockResolvedValue(undefined),
      showProjectTips: jest.fn(),
      logger: { tip: jest.fn() }
    }
  }

  test('npm generation installs and prepares with the pinned npm executable', async () => {
    const spawn = jest.spyOn(childProcess, 'spawnSync').mockReturnValue({ status: 0 })
    const ctx = context('npm')
    await require('../saofile').completed.call(ctx)
    const calls = spawn.mock.calls.filter((call) => call[0] === 'npm')
    expect(calls).toHaveLength(2)
    expect(calls[0][1]).toEqual(['exec', '--yes', '--package=npm@11.21.0', '--', 'npm', 'install'])
    expect(calls[1][1]).toEqual([
      'exec',
      '--yes',
      '--package=npm@11.21.0',
      '--',
      'npm',
      'run',
      'prepare'
    ])
    expect(ctx.npmInstall).not.toHaveBeenCalled()
  })

  test('npm generation stops if the pinned install fails', async () => {
    const spawn = jest
      .spyOn(childProcess, 'spawnSync')
      .mockImplementation((command) => ({ status: command === 'npm' ? 1 : 0 }))
    const ctx = context('npm')
    await expect(require('../saofile').completed.call(ctx)).rejects.toThrow(
      'Pinned npm setup failed'
    )
    expect(spawn.mock.calls.filter((call) => call[0] === 'npm')).toHaveLength(1)
    expect(ctx.showProjectTips).not.toHaveBeenCalled()
  })

  test('pnpm generation retains pnpm installation and preparation', async () => {
    jest.spyOn(childProcess, 'spawnSync').mockReturnValue({ status: 0 })
    const ctx = context('pnpm')
    await require('../saofile').completed.call(ctx)
    expect(ctx.npmInstall).toHaveBeenNthCalledWith(1, { npmClient: 'pnpm' })
    expect(ctx.npmInstall).toHaveBeenNthCalledWith(2, {
      npmClient: 'pnpm',
      args: ['run', 'prepare']
    })
  })
})
