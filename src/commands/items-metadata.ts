import { InvalidArgumentError, type Command } from 'commander';
import type { RemoteSearchResult } from '../types/index.js';
import { createApiClient, handleError } from './utils.js';

/**
 * Parses the selected identify result before creating a client or sending a request.
 * @param json - The JSON object selected from identify output.
 * @returns The unmodified Jellyfin remote search result.
 */
function parseSearchResult(json: string): RemoteSearchResult {
  let result: unknown;
  try {
    result = JSON.parse(json);
  } catch {
    throw new InvalidArgumentError('Expected valid RemoteSearchResult JSON from items identify.');
  }
  if (result === null || typeof result !== 'object' || Array.isArray(result) || Object.keys(result).length === 0) {
    throw new InvalidArgumentError('Expected one non-empty RemoteSearchResult object from items identify.');
  }
  return result as RemoteSearchResult;
}

/**
 * Performs the add metadata commands operation through the typed Jellyfin API boundary.
 * @param cmd - The Commander command that receives the configured subcommands.
 */
export function addMetadataCommands(cmd: Command): void {
  cmd.command('update <itemId>')
    .description('Update item metadata')
    .option('-f, --format <format>', 'Output format')
    .option('--name <name>', 'Item name')
    .option('--overview <text>', 'Item overview/description')
    .option('--genres <genres>', 'Genres (comma-separated)')
    .option('--tags <tags>', 'Tags (comma-separated)')
    .option('--studios <studios>', 'Studios (comma-separated)')
    .option('--year <year>', 'Production year')
    .option('--rating <rating>', 'Official rating (e.g., PG, R)')
    .option('--community-rating <rating>', 'Community rating (0-10)')
    .option('--premiere-date <date>', 'Premiere date (YYYY-MM-DD)')
    .option('--sort-name <name>', 'Sort name')
    .option('--trailer-url <url>', 'Trailer URL')
    .action(async (itemId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const item = await client.getItem(itemId);
        if (options.name !== undefined) item.Name = options.name;
        if (options.overview !== undefined) item.Overview = options.overview;
        if (options.genres !== undefined) item.Genres = options.genres.split(',');
        if (options.tags !== undefined) item.Tags = options.tags.split(',');
        if (options.studios !== undefined) item.Studios = options.studios.split(',').map((s: string) => ({ Name: s }));
        if (options.year !== undefined) item.ProductionYear = parseInt(options.year, 10);
        if (options.rating !== undefined) item.OfficialRating = options.rating;
        if (options.communityRating !== undefined) item.CommunityRating = parseFloat(options.communityRating);
        if (options.premiereDate !== undefined) item.PremiereDate = options.premiereDate;
        if (options.sortName !== undefined) item.SortName = options.sortName;
        if (options.trailerUrl !== undefined) item.RemoteTrailers = [{ Url: options.trailerUrl }];
        await client.updateItem(itemId, item);
        console.log(formatter.formatMessage(`Item ${itemId} updated successfully`, true));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('identify <itemId>')
    .description('Search remote metadata providers to identify/re-identify an item')
    .option('-f, --format <format>', 'Output format')
    .option('--type <type>', 'Item type (Movie, Series, MusicAlbum, MusicArtist, Person, Trailer)', 'Movie')
    .option('--name <name>', 'Override search name')
    .option('--year <year>', 'Override search year')
    .option('--provider <name>', 'Specific provider name (e.g. TheMovieDb)')
    .action(async (itemId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const item = await client.getItem(itemId);
        const typeMap: Record<string, string> = {
          Movie: 'Movie', Series: 'Series', MusicAlbum: 'MusicAlbum',
          MusicArtist: 'MusicArtist', Person: 'Person', Trailer: 'Trailer',
        };
        const searchType = typeMap[options.type] ?? 'Movie';
        const results = await client.remoteSearch(searchType, {
          SearchInfo: {
            Name: options.name ?? item.Name,
            Year: options.year ? parseInt(options.year, 10) : item.ProductionYear,
            ItemId: itemId,
          },
          SearchProviderName: options.provider,
          IncludeDisabledProviders: false,
        });
        console.log(formatter.formatToon(results.map((r) => ({
          name: r.Name,
          year: r.ProductionYear,
          premiere: r.PremiereDate,
          provider: r.SearchProviderName,
          overview: r.Overview ? r.Overview.substring(0, 100) + (r.Overview.length > 100 ? '...' : '') : undefined,
          ids: r.ProviderIds,
          image: r.ImageUrl,
          result: r,
        })), 'identify_results'));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('apply-match <itemId>')
    .description('Apply a remote metadata match to an item (use after identify)')
    .option('-f, --format <format>', 'Output format')
    .requiredOption('--body-json <json>', 'RemoteSearchResult JSON (the result field of one identify match)', parseSearchResult)
    .option('--replace-images', 'Replace all images')
    .action(async (itemId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        await client.applySearchResult(itemId, options.bodyJson, {
          replaceAllImages: options.replaceImages,
        });
        console.log(formatter.formatMessage(`Metadata match applied to item ${itemId}`, true));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('critic-reviews <itemId>').description('Get critic reviews for an item')
    .option('-f, --format <format>', 'Output format')
    .action(async (itemId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const result = await client.getCriticReviews(itemId);
        console.log(formatter.formatToon({
          total: result.TotalRecordCount,
          reviews: (result.Items ?? []).map((r) => ({
            reviewer: r.ReviewerName,
            date: r.Date,
            is_negative: r.IsNegative,
            body: r.Body ? r.Body.substring(0, 200) : undefined,
            url: r.Url,
          })),
        }, 'critic_reviews'));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('download-url <itemId>').description('Print an item download URL with an ApiKey query credential (requires an API key or username and password)')
    .option('-f, --format <format>', 'Output format')
    .action(async (itemId, options) => {
      const { client, format, formatter } = await createApiClient(options, 'url-with-token');
      try {
        const url = client.getItemDownloadUrl(itemId);
        console.log(formatter.formatToon({ url, item_id: itemId }, 'download_url'));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('root').description('Get the root virtual folder for the current user')
    .option('-f, --format <format>', 'Output format')
    .action(async (options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const root = await client.getItemRootFolder();
        console.log(formatter.formatItem(root));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('set-content-type <itemId> <contentType>').description('Set content type for an item (e.g. TvShows, Movies, Music)')
    .option('-f, --format <format>', 'Output format')
    .action(async (itemId, contentType, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        await client.setItemContentType(itemId, contentType);
        console.log(formatter.formatMessage(`Content type set to '${contentType}' for item ${itemId}`, true));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('metadata-editor <itemId>').description('Get metadata editor data for an item (external IDs, lock status, content type options)')
    .option('-f, --format <format>', 'Output format')
    .action(async (itemId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const info = await client.getMetadataEditorInfo(itemId);
        console.log(formatter.formatToon(info, 'metadata_editor'));
      } catch (err) { handleError(err, format); }
    });
}
