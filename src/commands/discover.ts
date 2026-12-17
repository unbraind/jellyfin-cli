import { Command } from 'commander';
import { ITEM_SORT_FIELDS, type ItemSortField } from '../types/index.js';
import { createApiClient, handleError } from './utils.js';

/**
 * Builds the discover command tree with validated options and actions.
 * @returns - The configured Commander command tree.
 */
export function createDiscoverCommand(): Command {
  const cmd = new Command('discover');

  cmd
    .command('recommendations')
    .description('Get recommendations')
    .option('-f, --format <format>', 'Output format')
    .option('--categories <number>', 'Category limit', '6')
    .option('--items <number>', 'Items per category', '8')
    .action(async (options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const recommendations = await client.getRecommendations({
          categoryLimit: parseInt(options.categories, 10),
          itemLimit: parseInt(options.items, 10),
        });
        const simplified = recommendations.map((r) => ({
          baseline_item: r.BaselineItemName,
          category_id: r.CategoryId,
          type: r.RecommendationType,
          items: r.Items?.slice(0, 5).map((i) => ({
            id: i.Id,
            name: i.Name,
            type: i.Type,
            year: i.ProductionYear,
          })),
        }));
        console.log(formatter.formatToon(simplified, 'recommendations'));
      } catch (err) {
        handleError(err, format);
      }
    });

  cmd
    .command('mix <itemId>')
    .description('Get instant mix for an item')
    .option('-f, --format <format>', 'Output format')
    .option('--limit <number>', 'Limit', '50')
    .action(async (itemId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const result = await client.getInstantMix(itemId, {
          limit: parseInt(options.limit, 10),
        });
        console.log(formatter.formatItems(result.Items ?? []));
      } catch (err) {
        handleError(err, format);
      }
    });

  cmd.command('album-mix <albumId>').description('Get instant mix based on an album')
    .option('-f, --format <format>', 'Output format').option('--limit <number>', 'Limit', '50')
    .option('--user-id <id>', 'User ID (defaults to current user)')
    .action(async (albumId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const result = await client.getAlbumInstantMix(albumId, {
          limit: parseInt(options.limit, 10),
          userId: options.userId,
        });
        console.log(formatter.formatItems(result.Items ?? []));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('song-mix <songId>').description('Get instant mix based on a song')
    .option('-f, --format <format>', 'Output format').option('--limit <number>', 'Limit', '50')
    .option('--user-id <id>', 'User ID (defaults to current user)')
    .action(async (songId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const result = await client.getSongInstantMix(songId, {
          limit: parseInt(options.limit, 10),
          userId: options.userId,
        });
        console.log(formatter.formatItems(result.Items ?? []));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('artist-mix <artistId>').description('Get instant mix based on an artist ID')
    .option('-f, --format <format>', 'Output format').option('--limit <number>', 'Limit', '50')
    .action(async (artistId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const result = await client.getArtistInstantMix(artistId, { limit: parseInt(options.limit, 10) });
        console.log(formatter.formatItems(result.Items ?? []));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('genre-mix <genreName>').description('Get instant mix based on a music genre name')
    .option('-f, --format <format>', 'Output format').option('--limit <number>', 'Limit', '50')
    .action(async (genreName, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const result = await client.getMusicGenreInstantMix(genreName, { limit: parseInt(options.limit, 10) });
        console.log(formatter.formatItems(result.Items ?? []));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('playlist-mix <playlistId>').description('Get instant mix based on a playlist')
    .option('-f, --format <format>', 'Output format').option('--limit <number>', 'Limit', '50')
    .action(async (playlistId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const result = await client.getPlaylistInstantMix(playlistId, { limit: parseInt(options.limit, 10) });
        console.log(formatter.formatItems(result.Items ?? []));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('trailers').description('Browse trailer items in the library')
    .option('-f, --format <format>', 'Output format').option('--limit <number>', 'Limit', '20')
    .option('--offset <number>', 'Start index', '0').option('--sort <field>', 'Sort field')
    .option('--user-id <id>', 'User ID (defaults to current user)')
    .action(async (options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        // Try the dedicated /Trailers endpoint first (requires Trailers plugin).
        // Fall back to Items API with IncludeItemTypes=Trailer for servers without the plugin.
        let items;
        try {
          const trailerSort = options.sort
            ? [options.sort] as ItemSortField[]
            : undefined;
          if (trailerSort?.some((field) => !ITEM_SORT_FIELDS.includes(field))) {
            throw new Error(`Invalid trailer sort field '${options.sort}'`);
          }
          const result = await client.getTrailers({
            userId: options.userId,
            limit: parseInt(options.limit, 10),
            startIndex: parseInt(options.offset, 10),
            sortBy: trailerSort,
          });
          items = result.Items ?? [];
        } catch {
          const result = await client.getItems({
            userId: options.userId,
            includeItemTypes: ['Trailer'],
            recursive: true,
            limit: parseInt(options.limit, 10),
            startIndex: parseInt(options.offset, 10),
            sortBy: options.sort,
          });
          items = result.Items ?? [];
        }
        console.log(formatter.formatItems(items));
      } catch (err) { handleError(err, format); }
    });

  return cmd;
}
