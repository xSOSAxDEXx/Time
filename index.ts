// The app's first code. Android's arrive-and-leave task is defined here,
// before Expo Router starts: when Android wakes Punch'd in the background
// (app closed), no screen loads, so a task defined from a screen or the root
// layout is never found and the arrival or departure is dropped.
// The weekly summary's Friday clock-out watch is started here for the same
// reason: "Clock out?" can be answered with the app closed.
import './src/geofence/task';
import { watchFridayClockOut } from './src/notifications/summaryWatch';
import 'expo-router/entry';

watchFridayClockOut();
