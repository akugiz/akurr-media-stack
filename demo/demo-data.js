/* Sample data only. This file is never loaded by Home Assistant. */
const GiB=1024**3,MiB=1024**2;
const image=path=>`https://image.tmdb.org/t/p/w342/${path}`;
const movies=[
  {id:693134,title:"Dune: Part Two",year:"2024",poster:image("1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg"),rating:8.2,overview:"Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family."},
  {id:157336,title:"Interstellar",year:"2014",poster:image("gEU2QniE6E77NI6lCU6MxlNBvIx.jpg"),rating:8.5,overview:"A team of explorers travel beyond this galaxy to discover whether mankind has a future among the stars.",media_status:3},
  {id:1184918,title:"The Wild Robot",year:"2024",poster:image("wTnV3PCVW5O92JMrFvvrRcV39RU.jpg"),rating:8.3,overview:"After a shipwreck, an intelligent robot adapts to a remote island and the animals that call it home."},
  {id:496243,title:"Parasite",year:"2019",poster:image("7IiTTgloJzvGI1TAYymCfbfl3vT.jpg"),rating:8.5,overview:"The paths of two very different families become intertwined.",media_status:5},
  {id:286217,title:"The Martian",year:"2015",poster:image("5BHuvQ6p9kfc091Z8RiFNhCwL4b.jpg"),rating:8.0,overview:"An astronaut stranded on Mars must find a way to survive until help arrives."},
  {id:872585,title:"Oppenheimer",year:"2023",poster:image("ptpr0kGAckfQkJeJIt8st5dglvd.jpg"),rating:8.1,overview:"The story of American scientist J. Robert Oppenheimer and his role in the development of the atomic bomb."},
  {id:155,title:"The Dark Knight",year:"2008",poster:image("qJ2tW6WMUDux911r6m7haRef0WH.jpg"),rating:8.5,overview:"Batman faces his greatest psychological and physical test as Gotham falls into chaos.",media_status:5},
  {id:76341,title:"Mad Max: Fury Road",year:"2015",poster:image("8tZYtuWezp8JbcsvHYO0O46tFbo.jpg"),rating:7.6,overview:"Two rebels race across a desert wasteland in search of a way home."},
].map(m=>({...m,media_type:"movie",media_status:m.media_status||1}));
const demoJellyfinLibraries = [
  {id: "a".repeat(32), name: "Movies"},
  {id: "b".repeat(32), name: "Lithuanian movies"},
];
const demoJellyfinGenres = ["Action", "Animation", "Drama", "Science fiction", "Thriller"].map((name, index) =>
  ({id: String(index + 1).repeat(32), name}));
const demoJellyfinGenresByMovie = [[0, 3], [2, 3], [1], [2, 4], [3], [2], [0, 4], [0]];
const demoJellyfinMovies = movies.map((movie, index) => {
  const genres = demoJellyfinGenresByMovie[index].map(genre => demoJellyfinGenres[genre]);
  const video = {codec: "hevc", width: 1920, height: 1080};
  const audio = index === 2 ? ["Lithuanian", "English"] : index === 0 ? ["English", "Lithuanian"] : ["English"];
  const file = {
    name: "1080p Blu-ray", size: [6.5, 9.2, 4.7, 7.1, 8.3, 10.4, 8.7, 6.2][index] * 1024 ** 3,
    container: "mkv", bitrate: 8_000_000, video, audio, subtitles: ["English", "Lithuanian"],
  };
  const files = index === 0 ? [file, {
    ...file, name: "4K Blu-ray", size: 24 * 1024 ** 3, bitrate: 22_000_000,
    video: {...video, width: 3840, height: 2160},
  }] : [file];
  const localCredits = index === 0 ? {
    directors: ["Denis Villeneuve"], cast: [{name: "Timothée Chalamet", character: "Paul Atreides"}],
  } : {};
  return {
    ...movie, ...localCredits, id: String(index + 1).padStart(32, "0"), tmdb_id: movie.id,
    minutes: [166, 169, 102, 132, 144, 180, 152, 120][index],
    library_id: demoJellyfinLibraries[index === 2 ? 1 : 0].id,
    genre_ids: genres.map(genre => genre.id), genres: genres.map(genre => genre.name),
    video, audio, files,
  };
});
const shows=[
  {id:1396,title:"Breaking Bad",year:"2008",poster:image("3xnWaLQjelJDDF7LT1WBo6f4BRe.jpg"),rating:8.9,overview:"A chemistry teacher's diagnosis leads him into a dangerous new world.",media_status:5},
  {id:100088,title:"The Last of Us",year:"2023",poster:image("uKvVjHNqB5VmOrdxqAt2F7J78ED.jpg"),rating:8.6,overview:"Two survivors cross a transformed America together."},
  {id:456,title:"The Simpsons",year:"1989",poster:image("vHqeLzYl3dEAutojCO26g0LIkom.jpg"),rating:8.0,overview:"The everyday adventures of Springfield's most famous family.",media_status:4},
  {id:1421,title:"Modern Family",year:"2009",poster:image("klL4rp2M4ZgxNsoRo4bYSJv2QZj.jpg"),rating:8.0,overview:"Three very different households navigate family life, one day at a time."},
  {id:2316,title:"The Office",year:"2005",poster:image("7DJKHzAi83BmQrWLrYYOqcoKfhN.jpg"),rating:8.6,overview:"Everyday life inside a paper company's very ordinary office."},
  {id:95396,title:"Severance",year:"2022",poster:image("pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg"),rating:8.7,overview:"A team of office workers discover the truth behind a procedure that divides work and personal memories."},
].map(m=>({...m,media_type:"tv",media_status:m.media_status||1}));
const demoJellyfinProfile = {id: "c".repeat(32), name: "Erin"};
const demoJellyfinTvLibrary = {id: "d".repeat(32), name: "TV shows"};
const demoJellyfinId = number => number.toString(16).padStart(32, "0");
const demoJellyfinShows = shows.map((show, index) => {
  return {
    ...show, id: demoJellyfinId(100 + index), tmdb_id: show.id, library_id: demoJellyfinTvLibrary.id,
    genre_ids: [demoJellyfinGenres[2].id], genres: ["Drama"],
    seasons: [1, 2].map(number => ({id: demoJellyfinId(1000 + index * 10 + number), name: `Season ${number}`, number})),
  };
});
const demoDiscoverDetails = new Map([
  [693134, {
    youtube_trailer_id: "Way9Dexny3w",
    genres: ["Science fiction", "Adventure"], runtime_minutes: 166, directors: ["Denis Villeneuve"], certification: "PG-13 (US)", imdb_id: "tt15239678",
    cast: [
      {name: "Timothée Chalamet", character: "Paul Atreides"}, {name: "Zendaya", character: "Chani"},
      {name: "Rebecca Ferguson", character: "Lady Jessica"}, {name: "Javier Bardem", character: "Stilgar"},
      {name: "Josh Brolin", character: "Gurney Halleck"}, {name: "Austin Butler", character: "Feyd-Rautha"},
    ],
  }],
  [1396, {
    youtube_trailer_id: "XZ8daibM3AE",
    genres: ["Drama", "Crime"], creators: ["Vince Gilligan"], episode_minutes: [45, 50], seasons: 5, episodes: 62,
    certification: "TV-MA (US)", imdb_id: "tt0903747", cast: [
      {name: "Bryan Cranston", character: "Walter White"}, {name: "Aaron Paul", character: "Jesse Pinkman"},
      {name: "Anna Gunn", character: "Skyler White"},
    ],
  }],
]);
function demoJellyfinEpisodes(show, season) {
  const episodeIdBase = Number.parseInt(show.id, 16) * 100 + season.number * 10;
  const names = show.title === "Breaking Bad" && season.number === 1 ? ["Pilot", "Cat’s in the Bag…", "…And the Bag’s in the River"] :
    ["Episode 1", "Episode 2", "Episode 3"];
  return names.map((title, index) => ({
    id: demoJellyfinId(episodeIdBase + index),
    title, media_type: "tv", series: show.title, series_id: show.id, season_number: season.number, episode_number: index + 1,
    poster: show.poster, files: [{
      name: "WEB-1080p", size: (index + 2) * 1024 ** 3, container: "mkv", bitrate: 6_000_000,
      video: {codec: "hevc", width: 1920, height: 1080}, audio: ["English", "Lithuanian"], subtitles: ["English", "Lithuanian"],
    }],
  }));
}
const now=Date.now();
const ago=m=>new Date(now-m*60000).toISOString();
const demoWatchHistory = [
  [40, "Alex", movies[2], 102], [75, "Erin", movies[1], 169],
  [310, "Alex", shows[0], 47, "S02E12", "Transcoding"],
  [1465, "Erin", shows[5], 48, "S01E03", "Direct Stream", "Tablet"],
  [1610, "Alex", shows[3], 22, "S01E02"], [2800, "Erin", movies[3], 132],
  [3250, "Erin", shows[5], 49, "S01E02"], [4360, "Alex", shows[0], 44, "S02E11", "Transcoding"],
  [5550, "Erin", movies[6], 138], [5790, "Alex", shows[3], 23, "S01E01"],
  [7330, "Erin", shows[5], 51, "S01E01", "Direct Play", "Tablet"],
  [8120, "Alex", movies[2], 28, null, "Direct Stream", "Phone"],
  [8710, "Erin", shows[2], 21, "S38E10"], [11620, "Alex", shows[0], 46, "S02E10"],
  [15490, "Erin", movies[4], 125], [18900, "Alex", shows[0], 45, "S02E09"],
  [24550, "Erin", movies[7], 118, null, "Transcoding"], [30750, "Alex", shows[0], 45, "S02E08"],
  [35900, "Erin", movies[0], 166], [39800, "Alex", shows[0], 47, "S02E07"],
].map(([minutes, user, item, length, episode, method = "Direct Play", device]) => ({
  user, title: item.title, poster: item.poster, episode, method, date: ago(minutes), duration: length * 60,
  device: device || (user === "Erin" ? "Living room TV" : "Bedroom TV"),
}));
const torrent=(n,title,progress,speed,group="downloading",category="movies")=>({hash:String(n).repeat(40),name:title,progress,size:(n+4)*GiB,downloaded:(n+4)*GiB*progress,uploaded:GiB,dlspeed:speed,upspeed:85*1024,eta:progress===1?8640000:Math.round((1-progress)*(n+4)*GiB/(speed||1)),ratio:.32*n,num_seeds:24+n*4,num_leechs:3,category,state:group==="seeding"?"uploading":group==="paused"?"stoppedDL":"downloading",group});
const demoTorrents=[
  torrent(1,"Dune.Part.Two.2024.2160p.WEB-DL.DDP5.1.HEVC",.68,4.2*MiB),
  torrent(2,"The.Last.of.Us.S02E03.1080p.WEB.H264",.42,2.7*MiB,"downloading","tv"),
  torrent(3,"The.Wild.Robot.2024.1080p.BluRay.LT-EN",.14,1.5*MiB),
  torrent(4,"Interstellar.2014.1080p.BluRay.x265",1,0,"seeding"),
  torrent(5,"Parasite.2019.1080p.BluRay",.23,0,"paused"),
  torrent(6,"The.Simpsons.S38E10.1080p.WEB",1,0,"seeding","tv"),
  torrent(7,"The.Dark.Knight.2008.1080p.BluRay",1,0,"seeding"),
].map((row, i) => {
  const {title, year, poster} = [movies[0], shows[1], movies[2], movies[1], movies[3], shows[2], movies[6]][i];
  return {...row, media: {service: row.category === "tv" ? "sonarr" : "radarr", title, year, poster}};
});
const history=[
  {...movies[3],media_id:4,state:"downloadFolderImported",indexer:"Torrent.ai",languages:["Korean","Lithuanian"],date:ago(8),quality:"Bluray-1080p"},
  {...shows[2],media_id:3,state:"downloadFolderImported",indexer:"Sample TV",languages:["English"],date:ago(19),episode:"S38E10",quality:"WEB-1080p"},
  {...movies[6],media_id:7,state:"downloadFolderImported",languages:["English"],date:ago(43),quality:"Bluray-1080p"},
  {...shows[0],media_id:1,state:"downloadFolderImported",indexer:"Torrent.ai",languages:["Lithuanian","English"],date:ago(64),episode:"S02E13",quality:"WEB-1080p"},
];
// Each sample indexer has its own category IDs. Only the demo uses these fixtures.
export const demoIndexers = [
  ["7", "Torrent.ai", ["LT","EN"], ["Filmai", "Filmai HD", "Serialai", "Serialai HD", "Animacija", "Animacija HD"]],
  ["9", "Screen UK", ["EN"], ["Movies HD", "Movies 4K", "TV HD", "TV 4K", "Animated films", "Animated series"]],
  ["12", "Kino RU", ["RU","EN"], ["Фильмы HD", "Фильмы 4K", "Сериалы HD", "Сериалы 4K", "Мультфильмы", "Мультсериалы"]],
  ["18", "Kino PL", ["PL","EN"], ["Filmy HD", "Filmy 4K", "Seriale HD", "Seriale 4K", "Animacja"]],
  ["24", "Serien DE", ["DE","EN"], [null, null, "Serien HD", "Serien 4K"]],
].map(([id, name, languages, names]) => ({
  id, name, languages, default:id==="7",
  groups: names.flatMap((label, n) => label ? [{id:String(n+1), label, tab:["movies","tv","animation"][Math.floor(n/2)]}] : []),
}));
function demoFeed() {
  const feed = {indexers:demoIndexers, movies:[], tv:[], animation:[]};
  const titles = [movies[0], movies[1], shows[3], shows[0], movies[2], shows[2],
    movies[3], movies[4], shows[4], shows[1], shows[2], movies[2]];
  const samples = [
    [0,1,2,3,4,5,6,7,8,9],
    [7,6,9,8,4,5,1,0,3,2],
    [6,0,3,2,4,5,7,1,9,8],
    [1,7,8,9,4,5,0,6,2,3],
    [0,1,9,3,4,5,0,1,2,8],
  ];
  demoIndexers.forEach((source, i) => {
    for (const group of source.groups) {
      const n = Number(group.id)-1;
      const quality = i === 0 ? (n%2 ? "1080p" : "576p") : (n%2 && n<4 ? "2160p" : "1080p");
      for (const offset of n<4 ? [0,6] : [0]) {
        const index = samples[i][n+offset];
        const media = titles[index];
        const languages = i === 0 && offset && n%2 ? ["EN"] : source.languages;
        const suffix = media.media_type === "tv" ? `S01E0${1+i+offset/3}` : `(${media.year})`;
        const minutes = 4+(n%2)*24+i*7+offset*20;
        feed[group.tab].push({
          ...media, id:(Number(source.id)*1000+n+offset).toString(16).padStart(64,"0"),
          indexer_id:source.id, group_ids:[group.id], languages,
          title:`${media.title} ${suffix} ${n%2 ? "BluRay" : "WEB-DL"} ${quality} ${languages.join("/")}`,
          size:Math.round((quality === "2160p" ? 9.6 : quality === "576p" ? 1.2 : 3.4) * GiB * (1+i/10+offset/12)),
          seeders:12+(index*11+i*7)%89, published:now/1000-minutes*60,
        });
      }
    }
  });
  return feed;
}
const movieGenres = [["Science Fiction", "Adventure"], ["Science Fiction", "Drama"], ["Animation", "Adventure"], ["Drama", "Thriller"], ["Science Fiction", "Drama"], ["Drama", "History"], ["Action", "Crime"], ["Action", "Adventure"]];
const seriesGenres = [["Crime", "Drama"], ["Drama", "Adventure"], ["Animation", "Comedy"], ["Comedy"], ["Comedy"], ["Drama", "Science Fiction"]];
const demoManagerFolders = {
  radarr: ["/data/media/movies", "/data/media/lithuanian_movies"],
  sonarr: ["/data/media/tv", "/data/media/animation"],
};
export const demoLibraries={
  radarr:movies.map((m,i)=>({...m,id:i+1,tmdb_id:m.id,added:ago(i*720),genres:movieGenres[i],root_folder:demoManagerFolders.radarr[i === 2 ? 1 : 0],has_file:[1,3,6].includes(i),monitored:i!==4,category:[1,3,6].includes(i)?"downloaded":i===4?"optional":i===7?"unreleased":"missing",size:8*GiB})),
  sonarr:shows.map((s,i)=>({...s,id:i+1,added:ago(i*720),genres:seriesGenres[i],root_folder:demoManagerFolders.sonarr[i === 2 ? 1 : 0],has_file:true,monitored:true,category:i===0?"downloaded":"missing",episodes:i===0?62:12,total_episodes:i===0?62:24,missing_episodes:i===0?0:12,size:40*GiB})),
};
const demoReleases=[
  {title:"1080p.WEB-DL.DDP5.1.H264-LT.EN",languages:["Lithuanian","English"],indexer:"Torrent.ai",quality:"WEB-1080p",size:4.7*GiB,seeders:85,protocol:"torrent",rejected:false,token:"demo-accepted-release-token-01"},
  {title:"1080p.BluRay.x265.AAC5.1-LT.EN",languages:["Lithuanian","English"],indexer:"Torrent.ai",quality:"Bluray-1080p",size:3.1*GiB,seeders:42,protocol:"torrent",rejected:false,token:"demo-accepted-release-token-02"},
  {title:"2160p.UHD.BluRay.REMUX.DTS-HD",languages:["English"],indexer:"Torrent.ai",quality:"Remux-2160p",size:57*GiB,seeders:12,protocol:"torrent",rejected:true,rejections:["Quality is not allowed in the selected profile."],token:"demo-rejected-release-token-03"},
];
const demoEpisodes = [
  {id: 90, season: 0, episode: 1, title: "Behind the scenes", has_file: false, monitored: false},
  ...[1, 2].flatMap(season => Array.from({length: 5}, (_, i) => ({
    id: season * 100 + i, season, episode: i + 1,
    title: season === 1 && i === 0 ? "Pilot" : `Episode ${i + 1}`,
    has_file: i < 3, monitored: true,
  }))),
];

function demoSonarrReleases(message) {
  const episode = demoEpisodes.find(row => row.id === message.media_id);
  const season = message.season_number ?? episode?.season;
  if (season == null) return [];
  const label = `S${String(season).padStart(2, "0")}`;
  const episodeLabel = `E${String(episode?.episode || 1).padStart(2, "0")}`;
  const single = {...demoReleases[0], title: `${label}${episodeLabel}.1080p.WEB-DL`, token: `demo-sonarr-episode-${label}${episodeLabel}`, full_season: false};
  const pack = {...demoReleases[1], title: `${label}.COMPLETE.1080p.WEB-DL`, token: `demo-sonarr-season-pack-${label}`, full_season: true};
  return season > 0 ? [single, pack] : [single];
}

function demoTvTracks(item) {
  const {audio = [], subtitles = []} = item.files?.[0] || {};
  const captions = subtitles.length ? {
    subtitle_index: -1, subtitle_revision: item.id.padStart(64, "f"),
    subtitle_tracks: subtitles.map((label, i) => ({index: 4 + i * 3, label})),
  } : {};
  if (audio.length < 2) return {...captions, audio_label: audio[0]};
  return {
    ...captions,
    audio_index: 1, audio_revision: item.id.padStart(64, "0"),
    audio_tracks: [
      {index: 1, label: "English · AC3 · 5.1"},
      {index: 3, label: "Lithuanian · AAC · Stereo"},
    ],
    audio: {mode: "direct", source: {codec: "ac3", layout: "5.1"}},
  };
}

export function createDemoHass({preview = false} = {}){
  let role="admin";
  const accounts = [
    {id: "admin", name: "Admin", is_admin: true, is_active: true},
    {id: "requester", name: "Household requester", is_admin: false, is_active: true},
    {id: "viewer", name: "Viewer", is_admin: false, is_active: true},
  ];
  const subscribers=new Set();
  const access = {seerr: ["requester"], jellyfin: preview ? ["requester"] : [], jellystat: []};
  const hasAccess = service => role === "admin" || access[service].includes(role);
  const phones = ["mobile_app_alex_phone", "mobile_app_guest_phone", "mobile_app_shared_tablet", "mobile_app_erin_phone"];
  const volumePhones = {mobile_app_erin_phone: "admin", mobile_app_alex_phone: "requester", mobile_app_guest_phone: "viewer"};
  const sharedPhones = new Set(["mobile_app_shared_tablet"]);
  let ownPlayer = {};
  const tvAssignments = preview ? {requester:{device_id:"demo-tv",jellyfin_profile:demoJellyfinProfile.id,tv_entity:"media_player.demo_tv"}} : {};
  const assignedTv = () => hasAccess("jellyfin") && tvAssignments[role];
  const canViewPlayback = () => hasAccess("jellystat") && (role === "admin" || Boolean(assignedTv()));
  const playbackRows = key => state.services.jellystat.data[key].filter(row =>
    role === "admin" || (assignedTv()?.jellyfin_profile === demoJellyfinProfile.id && row.user === demoJellyfinProfile.name));
  const canPlay = msg => role === "admin" || (assignedTv()?.device_id && msg.device_id === assignedTv().device_id &&
    (!msg.jellyfin_profile || msg.jellyfin_profile === assignedTv().jellyfin_profile));
  const series = structuredClone(shows);
  const requestedSeasons = new Map([[`${series[2].id}:false`, new Set([1])]]);
  const holidayFilm = {id: 9714, title: "Home Alone 3", year: "1997", media_type: "movie", media_status: 3,
    poster: image("9FKQ7sHImdWSjaBne8Rn1O8jASq.jpg"), overview: "Alex sets out to protect his neighbourhood from a gang of thieves."};
  const holidayItem = {...demoJellyfinMovies[1], ...holidayFilm, id: "9".repeat(32), tmdb_id: holidayFilm.id,
    minutes: 102, rating: null, genre_ids: [],
    genres: ["Family", "Comedy"], files: [{...demoJellyfinMovies[1].files[0], size: 3 * GiB}]};
  const requestOwners = new Map([[4, "admin"], [3, "requester"], [2, "requester"], [1, "requester"]]);
  const steps = new Map([[4, 1]]);
  const sampleMovies = () => steps.get(4) >= 5 ? [...demoJellyfinMovies, holidayItem] : demoJellyfinMovies;
  const requests = [
    {...holidayFilm, request_id: 4, request_status: 2, is_4k: false, seasons: [], profile: "HD-1080p", requested_at: ago(20), updated_at: ago(2)},
    {...series[2], request_id: 3, request_status: 2, is_4k: false, seasons: [1], profile: "HD-1080p", requested_at: ago(45), updated_at: ago(20)},
    {...movies[1], request_id: 2, request_status: 2, is_4k: false, seasons: [], profile: "Any", requested_at: ago(60), updated_at: ago(15)},
    {...movies[3], request_id: 1, request_status: 5, is_4k: false, seasons: [], profile: "HD-1080p", requested_at: ago(1450), updated_at: ago(1300)},
  ];
  function personalProgress(row) {
    let index = row.request_status === 5 ? 5 : 1;
    if (steps.has(row.request_id)) {
      index = Math.min(steps.get(row.request_id) + 1, 5);
      steps.set(row.request_id, index);
      row.request_status = index === 5 ? 5 : index === 0 ? 1 : 2;
      if (index === 5) row[row.is_4k ? "media_status_4k" : "media_status"] = 5;
    }
    const item = row.id === holidayFilm.id ? holidayItem : row.media_type === "tv" ?
      demoJellyfinShows.find(item => item.tmdb_id === row.id) : demoJellyfinMovies.find(item => item.tmdb_id === row.id);
    const canCheck = hasAccess("jellyfin") && (role === "admin" || assignedTv()?.jellyfin_profile);
    const stages = [{stage:"pending"}, {stage:"approved"},
      {stage:"downloading", percent:78, size:3 * GiB, downloaded:Math.floor(2.34 * GiB), eta:240},
      {stage:"importing", folder:row.media_type === "tv" ? "TV shows" : "Movies"}, {stage:"waiting"}];
    if (index < 5) return stages[index];
    if (!canCheck) return {stage:"reported"};
    if (!item || row.is_4k || (row.media_type === "tv" && !item.seasons.some(s => s.number === row.seasons[0]))) return {stage:"waiting"};
    return {stage:"ready", item_id:item.id, season:row.seasons[0]};
  }
  let torrents = structuredClone(demoTorrents);
  const libraries = structuredClone(demoLibraries);
  const demoTitleProfiles = new Map();
  const demoQualityProfiles = [{id: 1, name: "HD-1080p"}, {id: 2, name: "Ultra HD"}, {id: 3, name: "Any"}];
  const profileFor = (service, id) => demoTitleProfiles.get(`${service}:${id}`) || 1;
  function demoEditOptions(service, mediaId) {
    const row = libraries[service].find(item => item.id === mediaId);
    const roots = demoManagerFolders[service];
    const rootId = roots.indexOf(row.root_folder) + 1;
    const profileId = profileFor(service, mediaId);
    const folders = roots.map((path, index) => ({
      id: index + 1, path, destination: `${path}/${row.title} (${row.year})`,
    }));
    return {
      folders, profiles: structuredClone(demoQualityProfiles),
      root_id: rootId, profile_id: profileId, path: folders[rootId - 1].destination,
      revision: `${service === "radarr" ? "a" : "b"}${mediaId}${rootId}${profileId}`.padStart(64, "0"),
    };
  }
  const demoMovieFiles = new Map(libraries.radarr.filter(movie => movie.has_file).map(movie => {
    const name = `${movie.title} (${movie.year}).mkv`;
    return [movie.id, [{
      id: 100 + movie.id, revision: String(movie.id).padStart(64, "0"), name, path: `${demoEditOptions("radarr", movie.id).path}/${name}`,
      size: movie.size, date_added: ago(120), quality: movie.id === 4 ? "Remux-2160p" : "Bluray-1080p",
      resolution: movie.id === 4 ? "3840x2160" : "1920x1080",
      video_codec: "HEVC", dynamic_range: "SDR", languages: ["English", "Lithuanian"],
      audio: [{language: "English", codec: "AAC", channels: 5.1}, {language: "Lithuanian", codec: "AC3", channels: 2}],
      subtitles: "English",
    }]];
  }));
  const demoReplacementImports = new Map();
  const demoMovieSearches = new Map();
  const demoSonarrReplacements = new Map();
  const demoSonarrImports = new Map();
  const state={entry_id:"akurr-demo",title:"Akurr",services:{
    qbittorrent:{connected:true,error:null,data:{version:"v5.1.0",stats:{dl_info_speed:8.4*MiB,up_info_speed:512*1024,alltime_dl:4.2*1024**4,alltime_ul:1.6*1024**4,free_space_on_disk:1.24*1024**4},torrents}},
    radarr:{connected:true,error:null,data:{queue:{total:3,movie_progress:{[movies[0].id]:68,[movies[2].id]:14},rows:[
      {...movies[0],media_id:1,percent:68,indexer:"Torrent.ai",languages:["Lithuanian","English"],state:"downloading",quality:"WEB-2160p",eta:"00:24:00",connected_seeders:0},
      {...movies[2],media_id:3,percent:14,indexer:"Sample HD",languages:["English"],state:"downloading",quality:"Bluray-1080p",connected_seeders:5},
      {...movies[3],media_id:4,percent:100,indexer:"Torrent.ai",languages:["Korean","Lithuanian"],state:"importPending",quality:"Bluray-1080p",can_import:true},
    ]},history:{total:726,rows:history.filter(r=>r.media_type==="movie")}}},
    sonarr:{connected:true,error:null,data:{queue:{total:3,rows:[
      {...shows[1],id:501,media_id:2,indexer:"Torrent.ai",languages:["Lithuanian","English"],episode_id:202,season_number:2,percent:42,episode:"S02E03",quality:"HDTV-720p",state:"downloading",connected_seeders:0},
      ...[1, 2].map(n => ({...shows[3],id:501+n,media_id:4,indexer:"Sample TV",languages:["English"],episode_id:99+n,season_number:1,percent:58,
        episode:`S01E0${n}`,quality:"HDTV-720p",state:"downloading",shared_download:true,connected_seeders:3})),
    ]},history:{total:3885,rows:history.filter(r=>r.media_type==="tv")}}},
    seerr:{connected:true,error:null,data:{movies,tv:series}},
    jellyfin:{connected:true,error:null,data:{}},
    prowlarr:{connected:true,error:null,data:demoFeed()},
    jellystat:{connected:true,error:null,data:{
      sessions:[
        {id:"demo-living-room",title:"Dune: Part Two",poster:movies[0].poster,user:"Erin",device:"Living room TV",client:"Jellyfin for webOS",method:"Direct Play",position:2700,duration:9960,
          video:{mode:"direct",source:{codec:"hevc",width:3840,height:2160,bitrate:14000000}},
          audio:{mode:"direct",source:{codec:"ac3",layout:"5.1",bitrate:448000}},source_bitrate:14448000},
        {id:"demo-bedroom",title:"Breaking Bad",poster:shows[0].poster,episode:"S02E13 · ABQ",user:"Alex",device:"Bedroom TV",client:"Jellyfin for Android TV",method:"Transcoding",position:720,duration:2820,
          video:{mode:"transcoding",source:{codec:"hevc",width:1920,height:1080},output:{codec:"h264",width:1280,height:720}},
          audio:{mode:"direct",source:{codec:"aac",channels:2}},stream_bitrate:3600000,encoding_fps:124,transcode_reasons:["VideoCodecNotSupported"]},
      ],
      history:structuredClone(demoWatchHistory),
    }},
  }};
  const snapshot=()=>{
    const counts={all:torrents.length,downloading:0,seeding:0,paused:0,errors:0,other:0};
    for(const t of torrents)counts[t.group]++;
    state.services.qbittorrent.data.counts=counts;
    state.services.radarr.data.downloaded_movie_ids = libraries.radarr.filter(movie => movie.has_file).map(movie => movie.tmdb_id);
    const services = {...state.services};
    if (!canViewPlayback()) delete services.jellystat;
    else services.jellystat = {...services.jellystat, data: {sessions: playbackRows("sessions"), history: playbackRows("history").slice(0, 15)}};
    if (!hasAccess("jellyfin")) delete services.jellyfin;
    const tv = assignedTv();
    return structuredClone({...state,services,permissions:{manage:role==="admin",request:hasAccess("seerr")},
      ...(tv ? {assigned_tv: {jellyfin_device_id: tv.device_id, jellyfin_resume_profile: tv.jellyfin_profile,
        tv_power_entity: tv.tv_entity, tv_volume_entity: tv.tv_entity}} : {})});
  };
  let tvPlayback = null;
  let tvUpdated = 0;
  const episodeList = demoJellyfinShows.flatMap(show => show.seasons.flatMap(season => demoJellyfinEpisodes(show, season)));
  const tvNeighbors = () => {
    const episodes = episodeList.filter(item => item.series_id === tvPlayback.series_id);
    const index = episodes.findIndex(item => item.id === tvPlayback.item_id);
    return {previous: index > 0 ? episodes[index - 1] : null, next: index >= 0 ? episodes[index + 1] || null : null};
  };
  const setTvPlayback = (item, position = 0) => {
    tvState.state = "on";
    const sample = state.services.jellystat.data.sessions[1];
    tvPlayback = {
      ...sample, id: "demo-tv-session", item_id: item.id, title: item.series || item.title, series_id: item.series_id,
      poster: item.poster, poster_id: item.poster_id || item.series_id || item.id,
      episode: item.series ? item.title : null, device: "Living room TV", user: "Erin", client: "Jellyfin for webOS",
      ...demoTvTracks(item),
      duration: (item.minutes || 47) * 60, position, paused: false, can_seek: true,
    };
    tvUpdated = Date.now();
  };
  const tvPosition = () => tvPlayback.paused ? tvPlayback.position :
    Math.min(tvPlayback.duration, tvPlayback.position + (Date.now() - tvUpdated) / 1000);
  const tvEntity = "media_player.demo_tv";
  const tvAttributes = {friendly_name: "Living room TV", supported_features: 4 | 8 | 256 | 1024, volume_level: 0.24, is_volume_muted: false};
  const tvState = {entity_id: tvEntity, state: "on", attributes: tvAttributes};
  const update=()=>{for(const callback of subscribers)callback(snapshot());};
  return {
    get user() { return accounts.find(account => account.id === role); },
    states: {[tvEntity]: tvState},
    async callService(domain, service, data) {
      if ((role !== "admin" && assignedTv()?.tv_entity !== tvEntity) || domain !== "media_player" || data.entity_id !== tvEntity) throw new Error("This device is unavailable in the preview.");
      switch (service) {
        case "volume_set": tvAttributes.volume_level = data.volume_level; break;
        case "volume_mute": tvAttributes.is_volume_muted = data.is_volume_muted; break;
        case "volume_down": tvAttributes.volume_level = Math.max(0, tvAttributes.volume_level - 0.01); break;
        case "volume_up": tvAttributes.volume_level = Math.min(1, tvAttributes.volume_level + 0.01); break;
      }
      update();
    },
    connection:{subscribeMessage:async(callback)=>{subscribers.add(callback);callback(snapshot());return ()=>subscribers.delete(callback);}},
    callWS:async message=>{
      await new Promise(resolve=>setTimeout(resolve,130));
      if(message.type==="akurr/entries")return [{entry_id:"akurr-demo",title:"Akurr",services:Object.keys(state.services)}];
      if(message.type==="config/auth/list" && role==="admin")return structuredClone(accounts);
      if (message.type === "akurr/permissions") {
        if (role !== "admin" || message.entry_id !== "akurr-demo") throw new Error("Administrator access required.");
        const selectable = accounts.filter(user => user.is_active && !user.is_admin);
        const nextAccess = structuredClone(access);
        const nextTvs = structuredClone(tvAssignments);
        let nextOwn = ownPlayer;
        for (const {service, user_id, allowed} of message.changes || []) {
          if (!Object.hasOwn(access, service) || !selectable.some(user => user.id === user_id)) throw new Error("Choose an active user.");
          nextAccess[service] = nextAccess[service].filter(id => id !== user_id);
          if (allowed) nextAccess[service].push(user_id);
          else if (service === "jellyfin") delete nextTvs[user_id];
        }
        for (const {user_id, ...tv} of message.tv_changes || []) {
          if (tv.phone_player && (!tv.device_id || !tv.jellyfin_profile || !["controls","details"].includes(tv.phone_player))) {
            throw new Error("Select the Jellyfin profile and device for this phone player.");
          }
          if (tv.phone_buttons && (!tv.phone_player || !["skip", "episodes"].includes(tv.phone_buttons))) {
            throw new Error("Choose how to skip in a TV show.");
          }
          if (tv.volume_phone && (!tv.phone_player || !tv.tv_entity || volumePhones[tv.volume_phone] !== user_id)) {
            throw new Error("Choose this person's sample phone and pair a TV.");
          }
          if (user_id === role) {
            nextOwn = tv.phone_player ? tv : {};
            continue;
          }
          if (tv.notify_phone && (!tv.jellyfin_profile || !nextAccess.jellyfin.includes(user_id) ||
              !phones.includes(tv.notify_phone) || !["both", "movies", "episodes"].includes(tv.notify_for))) {
            throw new Error("Select a Jellyfin profile, a sample phone and an alert type.");
          }
          if (tv.jellyfin_profile && nextAccess.jellyfin.includes(user_id)) nextTvs[user_id] = tv;
          else delete nextTvs[user_id];
        }
        const used = Object.values(nextTvs).map(tv => tv.notify_phone).filter(Boolean);
        if (new Set(used).size !== used.length) throw new Error("That phone already gets alerts for someone else.");
        if (message.changes || message.tv_changes) {
          Object.assign(access, nextAccess);
          for (const key of Object.keys(tvAssignments)) delete tvAssignments[key];
          Object.assign(tvAssignments, nextTvs);
          ownPlayer = nextOwn;
          for (const phone of used) sharedPhones.delete(phone);
          update();
        }
        return structuredClone({accounts: selectable, access, tv_assignments: tvAssignments, own_player: ownPlayer, phones, volume_phones: volumePhones, shared_phones: [...sharedPhones]});
      }
      if(message.type==="akurr/data"){
        if(message.kind==="release_indexers" && role==="admin")return structuredClone(demoIndexers);
        if (message.kind === "tv_playback_status") {
          if (!canPlay(message)) throw new Error("This TV is unavailable to your account.");
          if (message.device_id !== "demo-tv" || !tvPlayback ||
              (message.jellyfin_item && tvPlayback.item_id !== message.jellyfin_item)) return null;
          const {poster, ...status} = tvPlayback;
          return {...status, ...(message.cached_poster_id === status.poster_id ? {} : {poster}), position: tvPosition()};
        }
        if (message.kind === "tv_episode_neighbors") {
          if (!canPlay(message) || message.device_id !== "demo-tv" || !tvPlayback ||
              tvPlayback.id !== message.playback_session || tvPlayback.item_id !== message.jellyfin_item) {
            throw new Error("The TV session has changed.");
          }
          return structuredClone(tvNeighbors());
        }
        if (message.kind.startsWith("jellyfin_") || message.kind === "tv_player_options") {
          if (!hasAccess("jellyfin") || (role !== "admin" && (["tv_player_options", "jellyfin_resume_users"].includes(message.kind) ||
              (["jellyfin_resume", "jellyfin_next_episode"].includes(message.kind) &&
              (!assignedTv() || message.jellyfin_profile !== assignedTv().jellyfin_profile))))) {
            throw new Error("You do not have permission for this action.");
          }
          if (message.kind === "tv_player_options") return {
            players: [{id: "demo-tv", name: "Living room TV", profile_id: demoJellyfinProfile.id}],
            tvs: [{id: tvEntity, name: "Living room Samsung TV", sources: ["TV", "HDMI", "Jellyfin"]}],
          };
          if (message.kind === "jellyfin_options") return {
            libraries: message.media_type === "tv" ? [demoJellyfinTvLibrary] : demoJellyfinLibraries,
            genres: demoJellyfinGenres,
          };
          if (message.kind === "jellyfin_movie") return sampleMovies().find(movie => movie.id === message.jellyfin_item);
          if (message.kind === "jellyfin_resume_users") return [demoJellyfinProfile];
          if (message.kind === "jellyfin_resume") {
            if (message.jellyfin_profile !== demoJellyfinProfile.id) return [];
            const show = demoJellyfinShows[0];
            return [
              {...demoJellyfinMovies[0], played_seconds: 2700, progress: 27},
              {...demoJellyfinEpisodes(show, show.seasons[0])[0], minutes: 47, played_seconds: 720, progress: 26},
              ...(preview ? [{...demoJellyfinMovies[1], played_seconds: 6180, progress: 61}] : []),
            ];
          }
          if (["jellyfin_show", "jellyfin_episodes", "jellyfin_next_episode"].includes(message.kind)) {
            const show = demoJellyfinShows.find(item => item.id === message.jellyfin_item);
            if (!show) throw new Error("This series is unavailable.");
            if (message.kind === "jellyfin_show") return show;
            if (message.kind === "jellyfin_next_episode") return demoJellyfinEpisodes(show, show.seasons[0])[1];
            const season = show.seasons.find(item => item.id === message.jellyfin_season);
            return season ? demoJellyfinEpisodes(show, season) : [];
          }
          const tv = message.kind === "jellyfin_shows";
          const query = message.movie_query.trim().toLowerCase();
          const rows = (tv ? demoJellyfinShows : sampleMovies()).filter(movie => movie.title.toLowerCase().includes(query) &&
            (!message.library_id || movie.library_id === message.library_id) &&
            (!message.genre_id || movie.genre_ids.includes(message.genre_id)));
          if (preview && message.movie_sort === "added" && !tv) {
            const order=[1184918, 157336, 496243, 872585, 76341, 155, 286217, 693134];
            rows.sort((a,b)=>order.indexOf(a.tmdb_id)-order.indexOf(b.tmdb_id));
          }
          if (message.movie_sort === "rating") rows.sort((a, b) => b.rating - a.rating);
          else if (message.movie_sort === "year") rows.sort((a, b) => Number(b.year) - Number(a.year));
          else if (message.movie_sort === "title") rows.sort((a, b) => a.title.localeCompare(b.title));
          const offset = message.offset || 0, page_size = 48;
          return {[tv ? "shows" : "movies"]: rows.slice(offset, offset + page_size), total: rows.length, offset, page_size};
        }
        if (message.kind === "playback_stats") {
          if (!canViewPlayback()) throw new Error("Playback is available to allowed viewers.");
          const names = new Map();
          const history = playbackRows("history");
          const rows = history.slice(0, 250).map(({title, episode, user, date, device, client, duration, method}) => {
            if (!names.has(user)) names.set(user, names.size);
            return {title, episode, user, date, device, client, duration, method, viewer: names.get(user)};
          });
          return {rows, truncated: history.length > 250};
        }
        if (message.kind === "playback_sessions" || message.kind === "playback_history") {
          if (!canViewPlayback()) throw new Error("Playback is available to allowed viewers.");
          if (message.kind === "playback_history") return structuredClone(playbackRows("history").slice(0, 15));
          const elapsed = Math.floor((Date.now() - now) / 1000);
          return playbackRows("sessions").map(row => ({...row, position: Math.min(row.duration, row.position + elapsed)}));
        }
        if(message.kind==="library")return structuredClone(libraries[message.service]);
        if (message.kind === "edit_options") {
          if (role !== "admin") throw new Error("Only administrators can edit titles.");
          return demoEditOptions(message.service, message.media_id);
        }
        if (message.kind === "library_details" || message.kind === "library_options") {
          const library = libraries[message.service];
          const root_folders = demoManagerFolders[message.service];
          const active_root_folders = root_folders.filter(folder => library.some(row => row.root_folder === folder));
          if (message.kind === "library_options") {
            const genres = [...new Set(library.flatMap(row => row.genres))].sort();
            return structuredClone({root_folders, active_root_folders, genres});
          }
          const rows = library.map(row => ({
            ...row, quality_profile: demoQualityProfiles.find(p => p.id === profileFor(message.service, row.id))?.name,
          }));
          return structuredClone({rows, root_folders, active_root_folders});
        }
        if(message.kind==="movie_files")return structuredClone(demoMovieFiles.get(message.media_id) || []);
        if (message.kind === "episode_files") {
          const show = libraries.sonarr.find(row => row.id === message.series_id);
          if (!show) return [];
          const lengths = show.id === 1 ? [7, 13, 13, 13, 16] : [8, 4];
          return lengths.flatMap((length, index) => Array.from({length}, (_, i) => {
            const season = index + 1, episode = i + 1;
            const code = `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`;
            const name = `${show.title} - ${code}.mkv`;
            const title = index === 0 && i === 0 ? "Pilot" : `Episode ${episode}`;
            return {
              id: season * 100 + episode, episodes: [{season, episode, title}], name,
              path: `${show.root_folder}/${show.title} (${show.year})/Season ${season}/${name}`,
              size: Math.round(show.size / show.episodes), date_added: ago(60 + i * 7),
              quality: index ? "Bluray-1080p" : "WEBDL-1080p", resolution: "1920x1080",
              video_codec: index ? "HEVC" : "H.264", languages: ["English", "Lithuanian"],
              audio: [{language: "eng/lit", codec: "EAC3", channels: 5.1}], subtitles: "eng/lit",
            };
          }));
        }
        if(message.kind==="search")return {page:1,total_pages:1,results:structuredClone([...movies,...series].filter(m=>m.title.toLowerCase().includes(message.query.toLowerCase())))};
        if (message.kind === "seerr_explore") return structuredClone(
          (message.media_type === "movie" ? movies : series).slice(0, message.explore_limit),
        );
        if (message.kind === "seerr_requests") {
          if (!hasAccess("seerr")) throw new Error("You do not have permission for this action.");
          if (!state.services.seerr.connected) throw new Error("Cannot reach Seerr.");
          const status = {pending: 1, approved: 2, failed: 4, completed: 5}[message.request_status];
          const personal = message.personal || role !== "admin";
          const rows = requests.filter(r => (!personal || requestOwners.get(r.request_id) === role) &&
            (!message.media_type || r.media_type === message.media_type) &&
            (!status || r.request_status === status));
          if (message.request_sort === "oldest") rows.reverse();
          if (message.request_sort === "modified") rows.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
          const page = message.page || 1;
          const size = personal ? 5 : 10;
          return {page, total_pages: Math.max(1, Math.ceil(rows.length / size)),
            results: structuredClone(rows.slice((page - 1) * size, page * size).map(row => ({
              ...(personal ? {progress: personalProgress(row)} : {}), ...row, youtube_trailer_id: demoDiscoverDetails.get(row.id)?.youtube_trailer_id,
            })))};
        }
        if(message.kind === "request_options") {
          if (!hasAccess("seerr")) throw new Error("You do not have permission for this action.");
          const tv = message.media_type === "tv";
          const submitted = requestedSeasons.get(`${message.media_id}:${Boolean(message.is_4k)}`);
          const available = !message.is_4k && series.some(row => row.id === message.media_id && row.media_status === 5);
          const seasons = tv && message.media_id && !available ? [1, 2, 3].filter(n => !submitted?.has(n)) : [];
          if (message.is_4k) return {server_id: 1, profiles: [{id: 5, name: "Ultra HD"}], folders: [tv ? "/data/media/tv-4k" : "/data/media/movies-4k"], seasons};
          return {
            server_id: 0,
            profiles: [{id: 1, name: "HD-1080p"}, {id: tv ? 3 : 2, name: tv ? "TV Lithuanian" : "English + Lithuanian"}],
            folders: [tv ? "/data/media/tv" : "/data/media/movies", "/data/media/animation"],
            seasons,
          };
        }
        if (message.kind === "seerr_details") return structuredClone(demoDiscoverDetails.get(message.media_id) || {});
        if (message.kind === "ratings") return {
          criticsScore: 91, audienceScore: 94,
          ...(message.media_id === 693134 ? {imdbScore: 8.5, rottenTomatoesPath: "/m/dune_part_two"} : {}),
        };
        if (message.kind === "radarr_ratings") return message.media_id === 693134
          ? {imdbScore: 8.4, criticsScore: 92, metacriticScore: 79, traktScore: 8.3} : {};
        if(message.kind==="episodes")return structuredClone(demoEpisodes);
        if (message.kind === "sonarr_queue_imports") {
          const item = demoSonarrImports.get(message.queue_id);
          if (role !== "admin" || !item || item.seriesId !== message.media_id) throw new Error("Check Sonarr Activity again.");
          return structuredClone({choices: [item], messages: []});
        }
        if (message.kind === "radarr_queue_imports") {
          if (role !== "admin") throw new Error("Only Home Assistant administrators can import Radarr files.");
          const queued = state.services.radarr.data.queue.rows.find(row =>
            row.id === message.queue_id && row.media_id === message.media_id && row.can_import);
          if (!queued) throw new Error("This download is no longer waiting to import.");
          const current = demoMovieFiles.get(queued.media_id)?.[0];
          const reason = `Not an upgrade for existing movie file. Existing quality: ${current.quality}. New quality: ${queued.quality}.`;
          const item = {
            token: `demo-queue-import-${queued.id}`, queueId: queued.id, current: current.name,
            current_quality: current.quality, name: `${queued.title} (${queued.year}) LT-EN.mkv`,
            quality: queued.quality, size: 5 * GiB, languages: ["Lithuanian", "English"], rejections: [reason],
          };
          demoReplacementImports.set(queued.media_id, item);
          return structuredClone({choices: [item], messages: [reason]});
        }
        if (message.kind === "radarr_replacement_imports") {
          const item = demoReplacementImports.get(message.media_id);
          return item && role === "admin" ? structuredClone([item]) : [];
        }
        if (message.kind === "releases") {
          if (message.service === "sonarr") {
            const releases = demoSonarrReleases(message);
            if (message.replace_queue_id == null) {
              const pack = message.season_number != null;
              const target = demoEpisodes.filter(ep => pack ? ep.season === message.season_number : ep.id === message.media_id);
              const existing = target.filter(ep => ep.has_file).length;
              const release = releases.find(row => row.full_season === pack);
              if (release && target[0]?.season > 0 && (pack || !existing)) {
                releases.push({...release, title: `Alternate.${release.title}`, seeders: 27,
                  token: `${release.token}-unmatched-${message.series_id}`, rejected: true, rejections: ["Unknown Series"]});
              }
              if (role === "admin" && release && existing) {
                const season = target[0].season;
                const quality = season === 1 ? "SDTV" : "Bluray-2160p";
                release.token += `-library-${message.series_id}`;
                release.rejected = true;
                release.rejections = [`Existing file meets cutoff: ${quality}`];
                release.replace_library = {season, episode: pack ? null : target[0].episode, existing,
                  missing: target.length - existing, file_count: existing, qualities: [quality]};
                demoSonarrReplacements.set(release.token, {release, target, seriesId: message.series_id});
              }
              return structuredClone(releases);
            }
            const queued = state.services.sonarr.data.queue.rows.find(row => row.id === message.replace_queue_id);
            if (!queued || role !== "admin") throw new Error("Check Sonarr Activity again.");
            const matching = releases.filter(row => row.full_season === (message.season_number != null));
            const candidates = matching.flatMap(row => [row, {...row, title: row.title.replace("1080p", "720p"),
              quality: "WEB-720p", seeders: 12, token: row.token + "-720p"}]);
            return structuredClone(candidates.map(release => ({
              ...release, ...(release.full_season === Boolean(queued.shared_download) ? {
                replace_options: [{id: queued.id, title: queued.title + " · " + queued.quality,
                  episode_count: queued.shared_download ? 2 : 1}],
              } : {}),
            })));
          }
          const movie = libraries.radarr.find(item => item.id === message.media_id);
          const queued = state.services.radarr.data.queue.rows.find(row =>
            row.media_id === movie?.id && (message.replace_queue_id == null || row.id === message.replace_queue_id));
          if (message.replace_queue_id != null) {
            if (role !== "admin" || !queued) throw new Error("Check Radarr Activity again.");
            return demoReleases.map(release => {
              const token = `${release.token}-movie-${queued.id}-${demoMovieSearches.size}`;
              demoMovieSearches.set(token, {release, queueId: queued.id});
              return structuredClone({...release, token, replace_options: [{
                id: queued.id, title: `${queued.title} · ${queued.quality}`, completed: queued.can_import,
              }]});
            });
          }
          const current = demoMovieFiles.get(message.media_id)?.[0];
          return structuredClone(role === "admin" ? demoReleases.map(release => ({
            ...release,
            ...(queued ? {replace_options: [{id: queued.id, title: `${queued.title} · ${queued.quality}`}]} : {}),
            ...(current ? {replace_file: {id: current.id, name: current.name}} : {}),
          })) : demoReleases);
        }
      }
      if(message.type==="akurr/action"){
        const tvAction = ["play_on_tv", "tv_playback_control"].includes(message.action);
        if(role!=="admin"&&!(message.action==="request"&&hasAccess("seerr"))&&!(tvAction&&canPlay(message)))throw new Error("You do not have permission for this action.");
        if (message.action === "play_on_tv") {
          const item = message.media_type === "tv"
            ? episodeList.find(episode => episode.id === message.jellyfin_item)
            : sampleMovies().find(movie => movie.id === message.jellyfin_item || movie.tmdb_id === message.tmdb_id);
          if (!item) throw new Error("This title is unavailable on the preview TV.");
          setTvPlayback(item, message.jellyfin_profile ? (preview && item.tmdb_id===693134?2700:preview && item.tmdb_id===157336?6180:720) : 0);
          return {device: "Living room TV (preview)", item_id: item.id};
        }
        if (message.action === "tv_playback_control") {
          if (message.device_id !== "demo-tv" || !tvPlayback || tvPlayback.id !== message.playback_session ||
              tvPlayback.item_id !== message.jellyfin_item) throw new Error("The TV session has changed.");
          if (message.playback_control === "set_subtitle") {
            if (!tvPlayback.subtitle_revision || message.subtitle_revision !== tvPlayback.subtitle_revision ||
                (message.subtitle_index !== -1 && !tvPlayback.subtitle_tracks.some(track => track.index === message.subtitle_index))) {
              throw new Error("Choose an available subtitle track.");
            }
            tvPlayback.subtitle_index = message.subtitle_index;
            return {ok: true};
          }
          if (message.playback_control === "set_audio") {
            if (!tvPlayback.audio_revision || message.audio_revision !== tvPlayback.audio_revision ||
                !tvPlayback.audio_tracks.some(track => track.index === message.audio_index)) {
              throw new Error("Choose an available audio track.");
            }
            tvPlayback.audio_index = message.audio_index;
            tvPlayback.audio = {mode: "direct", source: message.audio_index === 1 ?
              {codec: "ac3", layout: "5.1"} : {codec: "aac", layout: "Stereo"}};
            return {ok: true};
          }
          const direction = {previous_episode: "previous", next_episode: "next"}[message.playback_control];
          if (direction) {
            const episode = tvNeighbors()[direction];
            if (!episode) throw new Error("This episode has no playable neighbor.");
            setTvPlayback(episode);
            return {ok: true, item_id: episode.id};
          }
          const start = tvPosition();
          switch (message.playback_control) {
            case "turn_off":
              if (message.confirmed_tv !== tvEntity || (role !== "admin" && assignedTv()?.tv_entity !== tvEntity)) {
                throw new Error("Confirm the paired TV before turning it off.");
              }
              tvState.state = "off";
              tvPlayback = null;
              update();
              break;
            case "stop": tvPlayback = null; break;
            case "pause": tvPlayback.paused = true; tvPlayback.position = start; break;
            case "resume": tvPlayback.paused = false; tvPlayback.position = start; break;
            case "skip_back": tvPlayback.position = Math.max(0, start - (message.skip_seconds ?? 10)); break;
            case "skip_forward": tvPlayback.position = Math.min(tvPlayback.duration, start + (message.skip_seconds ?? 30)); break;
            case "seek": tvPlayback.position = Math.min(tvPlayback.duration, Math.max(0, message.position_seconds)); break;
          }
          tvUpdated = Date.now();
          return {ok: true};
        }
        if (message.action === "torrent") {
          const hashes = new Set(message.torrent_hashes ?? [message.torrent_hash]);
          const paused = message.torrent_action === "pause";
          for (const row of torrents) {
            if (!hashes.has(row.hash)) continue;
            const complete = row.progress >= 1;
            row.group = paused ? "paused" : complete ? "seeding" : "downloading";
            row.state = paused ? (complete ? "stoppedUP" : "stoppedDL") : complete ? "uploading" : "downloading";
            row.dlspeed = row.group === "downloading" ? 4.2 * MiB : 0;
            row.upspeed = paused ? 0 : 85 * 1024;
          }
          update();
        }
        if (message.action === "delete_torrent") {
          const hashes = new Set(message.torrent_hashes ?? [message.torrent_hash]);
          torrents = torrents.filter(torrent => !hashes.has(torrent.hash));
          state.services.qbittorrent.data.torrents = torrents;
          update();
        }
        if(message.action==="request"){
          const row=(message.media_type === "tv" ? series : movies).find(m=>m.id===message.media_id);
          if (message.media_type === "tv") {
            const key = `${message.media_id}:${Boolean(message.is_4k)}`;
            const submitted = requestedSeasons.get(key) || new Set();
            for (const number of message.seasons) submitted.add(number);
            requestedSeasons.set(key, submitted);
          }
          if (row) {
            row[message.is_4k ? "media_status_4k" : "media_status"] = 2;
            const date = new Date().toISOString();
            requestOwners.set(requests.length + 1, role);
            steps.set(requests.length + 1, -1);
            requests.unshift({...row, request_id: requests.length + 1, request_status: 1,
              seasons: message.seasons || [], is_4k: Boolean(message.is_4k), requested_at: date, updated_at: date,
              profile: {1: "HD-1080p", 2: "English + Lithuanian", 3: "TV Lithuanian", 5: "Ultra HD"}[message.profile_id]});
          }
          update();
          return {id: row && requests[0].request_id, status: 1, tracked: Boolean(row)};
        }
        if (message.action === "update_title") {
          const {service, media_id, root_id, profile_id, move_files} = message;
          const options = demoEditOptions(service, media_id);
          const target = options.folders.find(f => f.id === root_id);
          if (!target || !options.profiles.some(p => p.id === profile_id) || options.revision !== message.edit_revision) {
            throw new Error("Reload settings before saving.");
          }
          const row = libraries[service].find(item => item.id === media_id);
          row.root_folder = target.path;
          demoTitleProfiles.set(`${service}:${media_id}`, profile_id);
          if (service === "radarr" && move_files) {
            for (const file of demoMovieFiles.get(media_id) || []) file.path = `${target.destination}/${file.name}`;
          }
          update();
          return {ok: true, move_requested: move_files};
        }
        if (message.action === "delete_movie_file") {
          const files = demoMovieFiles.get(message.media_id) || [];
          if (!files.some(file => file.id === message.file_id && file.revision === message.file_revision)) {
            throw new Error("This movie file has changed. Reload the file list and review it again.");
          }
          const kept = files.filter(file => file.id !== message.file_id);
          demoMovieFiles.set(message.media_id, kept);
          const movie = libraries.radarr.find(item => item.id === message.media_id);
          movie.has_file = kept.length > 0;
          movie.category = movie.has_file ? "downloaded" : movie.monitored ? "missing" : "optional";
          update();
        }
        if (message.action === "grab" && message.replace_library && message.service === "sonarr") {
          const selected = demoSonarrReplacements.get(message.token);
          if (!selected) throw new Error("Search Sonarr again.");
          demoSonarrReplacements.delete(message.token);
          const {release, target, seriesId} = selected;
          const queue = state.services.sonarr.data.queue;
          const id = Math.max(...queue.rows.map(item => item.id)) + 1;
          const held = release.replace_library.season === 2;
          const files = target.map(ep => {
            const episodes = `S0${ep.season}E0${ep.episode}`;
            return {episodes, name: `${episodes}.WEB-DL.mkv`, quality: release.quality, size: release.size / target.length};
          });
          queue.rows.push({...shows[seriesId - 1], id, media_id: seriesId, percent: held ? 100 : 0,
            episode: files[0].episodes, quality: release.quality, indexer: release.indexer, languages: release.languages,
            state: held ? "importPending" : "downloading", can_import: held});
          queue.total = queue.rows.length;
          if (held) demoSonarrImports.set(id, {seriesId, token: `demo-sonarr-import-${id}`, files,
            name: release.title, current: files.filter((_, i) => target[i].has_file).map(f => f.episodes).join(", "),
            current_quality: release.replace_library.qualities[0], size: release.size,
            rejections: ["Sonarr flagged this download as a possible downgrade."]});
          update();
        } else if (message.action === "grab" && message.replace_queue_id && message.service === "sonarr") {
          const rows = state.services.sonarr.data.queue.rows;
          const queued = rows.find(row => row.id === message.replace_queue_id);
          if (!queued) throw new Error("Check Sonarr Activity again.");
          for (const row of rows) {
            if (row === queued || (queued.shared_download && row.media_id === queued.media_id && row.shared_download)) {
              Object.assign(row, {quality: message.token.endsWith("-720p") ? "WEB-720p" : "WEB-1080p",
                indexer: demoReleases[0].indexer, languages: demoReleases[0].languages, percent: 0, connected_seeders: 1});
            }
          }
          update();
        } else if (message.action === "grab" && (message.replace_queue_id || demoMovieSearches.has(message.token))) {
          const queue = state.services.radarr.data.queue;
          const selection = demoMovieSearches.get(message.token);
          const queued = queue.rows.find(row => row.id === (selection?.queueId ?? message.replace_queue_id));
          const release = selection?.release ?? demoReleases.find(row => row.token === message.token);
          if (message.service !== "radarr" || !queued || !release || (message.replace_queue_id && message.replace_queue_id !== queued.id))
            throw new Error("This queued download changed. Search again.");
          demoMovieSearches.delete(message.token);
          const next = {quality: release.quality, indexer: release.indexer, languages: release.languages,
            percent: 0, state: "downloading", can_import: false, eta: null, connected_seeders: 1};
          if (message.replace_queue_id) {
            Object.assign(queued, next);
            queue.movie_progress[movies[queued.media_id - 1].id] = 0;
          } else {
            queue.rows.push({...queued, ...next, id: Math.max(...queue.rows.map(item => item.id)) + 1});
            queue.total = queue.rows.length;
          }
          update();
        }
        if (message.action === "grab" && message.replace_file_id) {
          const movie = libraries.radarr.find(row => demoMovieFiles.get(row.id)?.[0]?.id === message.replace_file_id);
          const release = demoReleases.find(row => row.token === message.token);
          if (!movie || !release) throw new Error("This library file changed. Search again.");
          demoReplacementImports.set(movie.id, {
            token: `demo-replace-file-${movie.id}`, current: demoMovieFiles.get(movie.id)[0].name,
            release: release.title, name: `${movie.title} - ${release.quality}.mkv`, quality: release.quality, size: release.size,
          });
        }
        if (message.action === "import_replacement" && message.service === "sonarr") {
          const entry = [...demoSonarrImports].find(([, item]) => item.token === message.token);
          if (!entry) throw new Error("Review the completed download again.");
          const queue = state.services.sonarr.data.queue;
          queue.rows = queue.rows.filter(row => row.id !== entry[0]);
          queue.total = queue.rows.length;
          demoSonarrImports.delete(entry[0]);
          update();
        } else if (message.action === "import_replacement") {
          const entry = [...demoReplacementImports].find(([, item]) => item.token === message.token);
          if (!entry) throw new Error("Review the completed download again before importing it.");
          const [movieId, importFile] = entry;
          const [current] = demoMovieFiles.get(movieId);
          Object.assign(current, {name: importFile.name, quality: importFile.quality, size: importFile.size});
          if (importFile.queueId) {
            const queue = state.services.radarr.data.queue;
            queue.rows = queue.rows.filter(row => row.id !== importFile.queueId);
            queue.total = queue.rows.length;
          }
          demoReplacementImports.delete(movieId);
          update();
        }
        return {ok:true,id:100,status:1};
      }
      throw new Error("Unsupported preview command.");
    },
    setRole(next){role=next;update();},
    toggleOffline(){const s=state.services.seerr;s.connected=!s.connected;s.error=s.connected?null:"Cannot reach Seerr. Check its address and connection.";update();},
  };
}
