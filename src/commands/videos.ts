import { Command } from 'commander';
import { createApiClient, handleError } from './utils.js';

/**
 * Builds the videos command tree with validated options and actions.
 * @returns - The configured Commander command tree.
 */
export function createVideosCommand(): Command {
  const cmd = new Command('videos');

  cmd
    .command('merge-versions <ids...>')
    .description('Merge multiple video items into a single record (space-separated IDs)')
    .option('-f, --format <format>', 'Output format')
    .action(async (ids, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        await client.mergeVideoVersions(ids);
        console.log(formatter.formatMessage(`Merged ${ids.length} video version(s) into a single record`, true));
      } catch (err) { handleError(err, format); }
    });

  cmd
    .command('delete-alternates <itemId>')
    .description('Delete all alternate video sources for an item')
    .option('-f, --format <format>', 'Output format')
    .option('--force', 'Skip confirmation')
    .action(async (itemId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      if (!options.force) {
        console.error('Use --force to confirm deletion of alternate sources');
        process.exit(1);
      }
      try {
        await client.deleteAlternateSources(itemId);
        console.log(formatter.formatMessage(`Alternate sources deleted for item ${itemId}`, true));
      } catch (err) { handleError(err, format); }
    });

  cmd
    .command('parts <itemId>')
    .description('Get additional parts (multi-part videos) for an item')
    .option('-f, --format <format>', 'Output format')
    .action(async (itemId, options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        const result = await client.getAdditionalParts(itemId);
        console.log(formatter.formatItems(result.Items ?? []));
      } catch (err) { handleError(err, format); }
    });

  cmd.command('cancel-transcoding').description('Cancel a playback transcode (Jellyfin 10.11 compatibility)')
    .option('-f, --format <format>', 'Output format')
    .requiredOption('--device <id>', 'Playback device ID')
    .requiredOption('--play-session-id <id>', 'Playback session ID from PlaybackInfo')
    .action(async (options) => {
      const { client, format, formatter } = await createApiClient(options);
      try {
        await client.cancelActiveEncodings(options.device, options.playSessionId);
        console.log(formatter.formatMessage('Active transcoding cancelled', true));
      } catch (err) { handleError(err, format); }
    });

  const pluginActions = [
    ['merge-episodes', 'Merge', 'episode', 'mergeEpisodeVersions'],
    ['merge-movies', 'Merge', 'movie', 'mergeMovieVersions'],
    ['split-episodes', 'Split', 'episode', 'splitEpisodeVersions'],
    ['split-movies', 'Split', 'movie', 'splitMovieVersions'],
  ] as const;
  for (const [name, action, media, method] of pluginActions) {
    cmd.command(name)
      .description(`${action} ${media} versions library-wide with the Merge Versions plugin`)
      .option('-f, --format <format>', 'Output format')
      .requiredOption('--confirm', 'Confirm the library-wide change')
      .addHelpText('after', '\nRequires an installed compatible plugin and Jellyfin authentication.\nPlugin 12.0.1 requires elevated credentials.')
      .allowExcessArguments(false)
      .action(async (options) => {
        const { client, format, formatter } = await createApiClient(options);
        try {
          await client[method](options.confirm);
          console.log(formatter.formatMessage(`Library-wide ${media} ${action.toLowerCase()} completed`, true));
        } catch (err) { handleError(err, format); }
      });
  }

  return cmd;
}
