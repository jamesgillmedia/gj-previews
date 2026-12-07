/* placeMatch · store build. No network and no place rules: the room opens on the city's own kind of place, named plainly. */
(function (G) {
  'use strict';
  var stub = { stub: true, match: function () { return Promise.resolve({ kind: 'coast', label: 'the coast',
    layers: { atmosphere: 'calm', stars: 'some', fog: 'off', water: 'ripples', wind: 'breezy', grain: 'off' } }); } };
  if (G.ii && G.ii.private) G.ii.private.installStub('placeMatch', stub);
})(window);
