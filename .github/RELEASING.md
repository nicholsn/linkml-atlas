# Release LinkML Atlas

The [PyPI workflow](workflows/publish.yml) runs when a maintainer publishes a stable GitHub release. Drafts, prereleases and tag pushes alone leave PyPI unchanged.

## Prepare the release

1. Set `project.version` in [pyproject.toml](../pyproject.toml) to a fresh version. Review the README as it also serves as the PyPI description.
2. Land the changes on `main` and check the [Pages build](https://github.com/nicholsn/linkml-atlas/actions/workflows/pages.yml) for that commit.
3. In [GitHub Releases](https://github.com/nicholsn/linkml-atlas/releases/new), create a tag on the tested commit with a leading `v` and the exact package version. For example, version `0.1.0` uses `v0.1.0`. Add release notes and publish the release.

## Verify publication

Watch [Publish to PyPI](https://github.com/nicholsn/linkml-atlas/actions/workflows/publish.yml). The build checks the tag, creates the wheel from the source archive, runs Twine and tests the installed wheel. The publish job uploads the two tested files with attestations. The final job installs that version from PyPI and generates both demos. Confirm the files on [PyPI](https://pypi.org/project/linkml-atlas/#files).

## Publishing access and retries

PyPI trusts the GitHub owner `nicholsn`, repository `linkml-atlas`, workflow `publish.yml` and environment `pypi`. The GitHub environment allows version tags matching `v*`. Only the publishing job requests an identity token. No stored PyPI token is required.

For the first release, register these values for project `linkml-atlas` on the [PyPI account publishing page](https://pypi.org/manage/account/publishing/). After the first successful publication, manage them in the project's publishing settings.

If an upload fails, check PyPI for the exact version and files first. If neither file exists, correct the authorization or transient problem and rerun the failed jobs on the original run. If only verification failed, rerun that job alone. For an incomplete release, inspect the uploaded files before proceeding. Use a new version for any changed package and leave published tags in place.
