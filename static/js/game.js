var S = window.STATIC_URL || '';
gameon.loadSound('theme', 'https://commondatastorage.googleapis.com/wordsmashing%2Fws-piano-theme2.mp3');
gameon.loadSound('score', S + '/gameon/static/music/star.mp3');
gameon.loadSound('win', S + '/gameon/static/music/winning-level.mp3');
gameon.loadSound('moved', S + '/static/music/moved-letter.m4a');
gameon.loadSound('moving', S + '/static/music/moving-letter.m4a');

words = {};
jQuery.get(S + '/static/js/american-english.txt', function (data) {
    var lines = data.split('\n');
    for (var i = 0; i < lines.length; i++) {
        var w = lines[i].trim();
        if (w) words[w] = 1;
    }
});

function thGame(e, level, extra) {
    var p = {game: 'wordsmashing', level: level.urlkey || (level.is_multiplayer ? 'versus' : level.id),
        mode: level.urlkey ? 'learn-english' : (level.is_multiplayer ? (level.computer_blue_opponent ? 'versus-1player' : 'versus-2player') : 'campaign')};
    if (level.difficulty && window.fixtures) p.difficulty = fixtures.difficultyIdToName(level.difficulty);
    for (var k in extra) p[k] = extra[k];
    try { window.th && window.th('track', e, p); } catch (x) {}
}

var wordsmashing = new (function () {
    "use strict";
    var self = {};

    self.Game = function (level) {
        var gameState = {};

        function construct() {
            thGame('game_started', level);
            gameon.pauseAll();
            gameon.loopSound("theme");

            gameState.players_turn = 1;
            gameState.isAnimating = false;
            gameState.destroyed = false;
            gameState._aiTimer = null;
            gameState._aiRaf = 0;
            var tiles = gameState.initialBoardTiles();
            gameState.board = new gameon.Board(level.width, level.height, tiles);

            var $html = $(evutils.render('templates/shared/game.jinja2'));
            gameState.board.render($html.find('.gameon-board'));
            gameState.destruct = function () {
                gameState.destroyed = true;
                gameState.isAnimating = false;
                if (gameState._aiTimer) {
                    clearTimeout(gameState._aiTimer);
                    gameState._aiTimer = null;
                }
                if (gameState._aiRaf) {
                    cancelAnimationFrame(gameState._aiRaf);
                    gameState._aiRaf = 0;
                }
                gameon.unblockUI();
                gameon.cleanBoards();
                gameon.pauseSound("theme");
                if (gameState.clock) {
                    if (typeof gameState.clock.destroy === 'function') {
                        gameState.clock.destroy();
                    } else {
                        gameState.clock.reset();
                    }
                }
            };

            if (level.is_multiplayer) {
                gameState.starBar = new gameon.StarBar(level.star_rating, 'progress-bar-danger');
                gameState.starBar.render($html.find('.mm-starbar'));
                gameState.starBar2 = new gameon.StarBar(level.star_rating, 'progress-bar-primary');
                gameState.starBar2.render($html.find('.mm-starbar2'));

                if (level.computer_blue_opponent) {
                    gameState.aiHandler = new gameState.AIHandler();
                }
            }
            else {
                gameState.starBar = new gameon.StarBar(level.star_rating);

                gameState.starBar.render($html.find('.mm-starbar'));
            }
            gameState.starBar.setCenterMessage(level.min_num_letters_in_a_word + '+ letter words');


            gameon.renderVolumeTo($html.find('.mm-volume'));

            gameState.requiredWords = [].concat(level.required_words || []);
            var requiredWordsDiv = $html.find('.learn-english-level_required-words');

            for (var i = 0; i < gameState.requiredWords.length; i++) {
                var word = gameState.requiredWords[i];
                requiredWordsDiv.append('<button type="button" id="learn-english-words-' + word + '" class="learn-english-level_required-word btn">' +
                    word + '</button>'
                )
            }

            gameState.endHandler = new gameState.EndHandler();
            gameState.endHandler.render($html.find('.mm-end-condition'));
            gameState.$html = $html;

            if (level.id == 1) {
                window.setTimeout(function () {
                    var $firstLevelFirstTile = $('#firstLevelFirstTile');
                    $firstLevelFirstTile.popover('show');
                }, 400);
            }
            if (level.id == 2) {
                window.setTimeout(function () {
                    var $firstPopup = $('#firstPopup');
                    $firstPopup.popover('show');
                }, 400);
            }
            if (level.id == 3) {
                window.setTimeout(function () {
                    var $canMoveIfClearPath = $('#canMoveIfClearPath');
                    $canMoveIfClearPath.popover('show');
                }, 400);
            }
            else if (level.id == 4) {
                window.setTimeout(function () {
                    var halfgrownTile = gameState.board.viewWhere(function (tile) {
                        return tile.halfgrown;
                    }).get(0).getRenderedTile();
                    halfgrownTile.attr('data-toggle', 'popover');
                    halfgrownTile.attr('data-placement', 'top');
                    halfgrownTile.attr('data-trigger', 'manual');
                    halfgrownTile.attr('data-content', 'Each turn letters grow onto the board. When the board fills up its game over!');
                    halfgrownTile.popover('show');

                    window.setTimeout(function () {
                        halfgrownTile.popover('hide');
                    }, 14000);
                }, 400);
            }
            else if (level.id == 6) {
                window.setTimeout(function () {
                    var lockedTile = gameState.board.viewWhere(function (tile) {
                        return tile.locked;
                    }).get(0).getRenderedTile();
                    lockedTile.attr('data-toggle', 'popover');
                    lockedTile.attr('data-placement', 'top');
                    lockedTile.attr('data-trigger', 'manual');
                    lockedTile.attr('data-content', 'Break locks by getting a word nearby!');
                    lockedTile.popover('show');

                    window.setTimeout(function () {
                        lockedTile.popover('hide');
                    }, 10000);
                }, 400);
            }

        }

        gameState.initialBoardTiles = function () {
            var tiles = [];
            if (level.id == 1) {
                var firstTile = new MainTile('D', true);
                var lastTile = new EmptyTile();
                var lastTileParentRender = lastTile.render;
                lastTile.render = function () {
                    var $renderedTile = $(lastTileParentRender());
                    $renderedTile.attr('id', 'firstLevelLastTile');
                    $renderedTile.attr('data-toggle', 'popover');
                    $renderedTile.attr('data-placement', 'top');
                    $renderedTile.attr('data-trigger', 'manual');
                    $renderedTile.attr('data-content', 'Slide the letter here to make a word');
                    return $renderedTile;
                };
                var firstTileParentRender = firstTile.render;
                firstTile.render = function () {
                    var $renderedTile = $(firstTileParentRender());
                    $renderedTile.attr('id', 'firstLevelFirstTile');
                    $renderedTile.attr('data-toggle', 'popover');
                    $renderedTile.attr('data-placement', 'top');
                    $renderedTile.attr('data-trigger', 'manual');
                    $renderedTile.attr('data-content', 'Click a letter to select it');

                    return $renderedTile;
                };
                var firstTileParentClick = firstTile.click;
                firstTile.click = function () {
                    firstTileParentClick();
                    var $firstLevelFirstTile = $('#firstLevelFirstTile');
                    $firstLevelFirstTile.popover('hide');
                    var $firstLevelLastTile = $('#firstLevelLastTile');
                    $firstLevelLastTile.popover('show');
                };
                var lastTileParentClick = lastTile.click;
                lastTile.click = function () {
                    lastTileParentClick();
                    var $firstLevelLastTile = $('#firstLevelLastTile');
                    $firstLevelLastTile.popover('hide');
                };
                tiles.push(firstTile);
                for (var i = 0; i < 11; i++) {
                    tiles.push(new EmptyTile());
                }
                tiles.push(new MainTile('W', true));
                tiles.push(new MainTile('O', true));
                tiles.push(new MainTile('R', true));
                tiles.push(lastTile);
                return tiles
            }
            else if (level.id == 2) {


                var showPopupTile = new MainTile('Q', true);
                var showPopupTileParentRender = showPopupTile.render;
                showPopupTile.render = function () {
                    var $renderedTile = $(showPopupTileParentRender());
                    $renderedTile.attr('id', 'firstPopup');
                    $renderedTile.attr('data-toggle', 'popover');
                    $renderedTile.attr('data-placement', 'top');
                    $renderedTile.attr('data-trigger', 'manual');
                    $renderedTile.attr('data-content', 'Some letters are worth more than others!');

                    return $renderedTile;
                };
                tiles.push(showPopupTile);

                tiles.push(new MainTile('U', true));
                tiles.push(new MainTile('E', true));
                tiles.push(new MainTile('E', true));
                tiles.push(new EmptyTile());

                tiles.push(new MainTile('F', true));
                tiles.push(new MainTile('R', true));
                tiles.push(new MainTile('O', true));
                tiles.push(new MainTile('W', true));
                tiles.push(new EmptyTile());

                tiles.push(new MainTile('N', true));
                tiles.push(new EmptyTile());
                tiles.push(new EmptyTile());
                tiles.push(new EmptyTile());
                tiles.push(new EmptyTile());
                return tiles;
            }
            else if (level.id == 3) {
                tiles.push(new EmptyTile());
                tiles.push(new MainTile('A', true));
                tiles.push(new EmptyTile());
                var showPopupTile = new MainTile('R', true);
                var showPopupTileParentRender = showPopupTile.render;
                showPopupTile.render = function () {
                    var $renderedTile = $(showPopupTileParentRender());
                    $renderedTile.attr('id', 'canMoveIfClearPath');
                    $renderedTile.attr('data-toggle', 'popover');
                    $renderedTile.attr('data-placement', 'top');
                    $renderedTile.attr('data-trigger', 'manual');
                    $renderedTile.attr('data-content', 'You can slide tiles only if there is a clear path!');

                    return $renderedTile;
                };
                tiles.push(showPopupTile);

                tiles.push(new MainTile('F', true));
                tiles.push(new EmptyTile());
                tiles.push(new MainTile('O', true));
                tiles.push(new MainTile('M', true));

                tiles.push(new EmptyTile());
                tiles.push(new EmptyTile());
                tiles.push(new EmptyTile());
                tiles.push(new EmptyTile());

                tiles.push(new EmptyTile());
                tiles.push(new MainTile('O', true));
                tiles.push(new EmptyTile());
                tiles.push(new EmptyTile());
                return tiles;
            }
            for (var i = 0; i < level.num_start_letters; i++) {
                var isRed = true;
                if (level.is_multiplayer && i >= level.num_start_letters / 2) {
                    isRed = false;
                }
                tiles.push(new MainTile(gameon.wordutils.getRandomLetter(), isRed));
            }
            addGrowersTo(tiles);
            var numSpaces = level.width * level.height - level.num_start_letters - level.growth_rate
                - level.locked_spaces.length - level.blocked_spaces.length;
            for (var i = 0; i < numSpaces; i++) {
                tiles.push(new EmptyTile());
            }
            tiles = gameon.shuffle(tiles);
            if (level.locked_spaces.length == 0) {
                return tiles;
            }
            var tilesWithLockedSpaces = [];
            for (var y = 0; y < level.height; y++) {
                for (var x = 0; x < level.width; x++) {
                    if (level.isLockedTileAt(y, x)) {
                        tilesWithLockedSpaces.push(new LockedTile());
                    }
                    else {
                        tilesWithLockedSpaces.push(tiles.pop());
                    }
                }
            }
            return tilesWithLockedSpaces;
        };
        function addGrowersTo(tiles) {
            for (var i = 0; i < level.growth_rate; i++) {
                var isRed = true;
                if (level.is_multiplayer && i >= level.growth_rate / 2) {
                    isRed = false;
                }
                tiles.push(new MainTile(gameon.wordutils.getRandomLetter(), isRed, true));
            }
        }

        function updateSelectionVisual(tile) {
            if (!tile || !gameState.board) return;
            var $el = gameState.board.getRenderedTile(tile.yPos, tile.xPos);
            if ($el && $el.length) {
                var $btn = $el.is('button') ? $el : $el.find('button').first();
                if ($btn.length) {
                    $btn.toggleClass('btn-warning', !!tile.selected)
                        .toggleClass('btn-danger', !tile.selected && !!tile.isRed)
                        .toggleClass('btn-primary', !tile.selected && !tile.isRed);
                    return;
                }
            }
            tile.reRender();
        }

        gameState.currentSelected = null;
        gameState.unselectAll = function () {
            if (!gameState.currentSelected) {
                return;
            }
            var prev = gameState.currentSelected;
            prev.selected = false;
            gameState.currentSelected = null;
            updateSelectionVisual(prev);
        };

        gameState.moveFromTo = function (startTile, endTile) {

        };

        var EmptyTile = function () {
            var self = {};
            self.canPassThrough = true;

            self.click = function () {
                if (gameState.destroyed || gameState.isAnimating || !gameState.currentSelected) {
                    return;
                }
                //moveto this
                var movingTile = gameState.currentSelected;
                var path = gameState.board.getPathFromTo(movingTile, self);
                if (path) {
                    var animationSpeed = 48;
                    if (gameState.players_turn == 2 && level.computer_blue_opponent) {
                        animationSpeed = 60;
                    }
                    gameState.isAnimating = true;
                    gameon.unmuteSound('moving');
                    gameon.playSound('moving');
                    gameState.board.animateTileAlongPath(movingTile, path, animationSpeed, function () {
                        if (gameState.destroyed) {
                            return;
                        }
                        gameState.board.swapTiles(movingTile, self);
                        gameState.isAnimating = false;
                        gameState.endHandler.turnEnd(movingTile);
                        gameon.muteSound('moving');
                        gameon.pauseSound('moving');
                    });
                }
            };

            self.render = function () {
                return '<div class="btn btn-lg btn-link"></div>';
            };
            return self;
        };

        var LockedTile = function () {
            var self = this;
            self.canPassThrough = false;
            self.locked = true;
            self.blocked = true;

            self.render = function () {
                return '<div class="btn btn-default btn-lg"><i class="fa fa-lock"></i></div>';
            };
        };

        var MainTile = function (letter, isRed, halfgrown) {
            var self = new EmptyTile();
            if (typeof halfgrown == 'undefined') {
                halfgrown = false;
            }

            self.letter = letter;
            self.points = gameon.wordutils.scoreLetter(letter);

            self.isRed = isRed;

            self.setHalfgrown = function (halfgrown) {
                self.halfgrown = halfgrown;
                self.canPassThrough = halfgrown;
                if (!self.halfgrown) {
                    self.oldClick = self.click;
                    self.click = function () {
                        if (gameState.destroyed || gameState.isAnimating) {
                            return;
                        }
                        var canClick = (self.isRed && gameState.players_turn == 1) || (!self.isRed && gameState.players_turn == 2);
                        if (!canClick) {
                            return;
                        }
                        if (!self.selected) {
                            gameState.unselectAll();
                            self.selected = true;
                            gameState.currentSelected = self;
                        }
                        else {
                            gameState.currentSelected = null;
                            self.selected = false;
                        }
                        updateSelectionVisual(self);
                    };
                }
                else {
                    if (self.oldClick) {
                        self.click = self.oldClick;
                    }
                }
            };

            self.setHalfgrown(halfgrown);

            self.selected = false;

            self.render = function () {
                var btnStyle = 'btn ';
                if (self.selected) {
                    btnStyle += 'btn-warning ';
                }
                else if (self.isRed) {
                    btnStyle += 'btn-danger ';
                }
                else {
                    btnStyle += 'btn-primary ';
                }
                if (self.locked) {
                    return '<button type="button" class="' + btnStyle + ' btn-lg" disabled="disabled">' +
                        '<span class="glyphicon glyphicon-lock"></span></button>';
                }
                if (self.halfgrown) {
                    btnStyle += ' btn-sm disabled';
                    return '<div class="grower"><button type="button" class="' + btnStyle + '">' + self.letter +
                        '</button></div>';
                }
                else {
                    btnStyle += ' btn-lg';
                }
                return '<button type="button" class="' + btnStyle + '">' + self.letter +
                    '<div class="gameon-btn-extra">' + self.points + '</div></button>';
            };
            return self;
        };
        gameState.MainTile = MainTile;
        gameState.EmptyTile = EmptyTile;


        gameState.EndHandler = function () {
            var endSelf = {};
            endSelf.moves = level.moves;
            endSelf.render = function (target) {
                endSelf.$target = $(target);
                if (level.moves) {
                    endSelf.$target.html('<p>Moves: ' + endSelf.moves + '</p>');
                }
                else {
                    endSelf.$target.html('<p>Time: <span class="gameon-clock"></span></p>');
                }
            };
            endSelf.setMoves = function (moves) {
                endSelf.moves = moves;
                if (moves <= 0) {
                    //todo settimeout so they can watch successanimation
                    endSelf.gameOver();
                    return;
                }
                endSelf.render(endSelf.$target);
            };

            function showScore(word, score) {
                gameState.board.fadingPopup('<button type="button" class="btn btn-success">' +
                    gameon.wordutils.capitaliseFirstLetter(word) + ' ' + score + ' Points!</button>');
            }

            function showDouble() {
                gameState.board.fadingPopup('<button type="button" class="btn btn-success">Double Points!</button>');
            }

            function getCombo(comboCount) {
                gameState.board.fadingPopup('<button type="button" class="btn btn-success">' + comboCount + 'X Combo. ' + comboCount + ' Points!</button>');
                return comboCount;
            }

            function growTiles() {
                for (var y = 0; y < level.height; y++) {
                    for (var x = 0; x < level.width; x++) {
                        var currentTile = gameState.board.getTile(y, x);
                        currentTile.justgrown = false;
                        if (currentTile.halfgrown) {
                            currentTile.setHalfgrown(false);
                            currentTile.justgrown = true;
                        }
                    }
                }
            }

            //ungrows tiles which just grew (only works once)
            function unGrowTiles() {
                for (var y = 0; y < level.height; y++) {
                    for (var x = 0; x < level.width; x++) {
                        var currentTile = gameState.board.getTile(y, x);
                        if (currentTile.justgrown) {
                            currentTile.setHalfgrown(true);
                            currentTile.justgrown = false;
                        }
                        else {
                            currentTile.justgrown = false;
                        }
                    }
                }
            }


            function unlock(y, x) {
                if (!gameState.board.isInBoard(y, x)) {
                    return;
                }
                var tile = gameState.board.getTile(y, x);
                if (!tile.locked) {
                    return;
                }
                gameState.board.setTile(y, x, new EmptyTile());

            }

            function unlockVWord(startTile, endTile) {
                //unlocks a horizontal word takes two xy coordinate pairs
                //try left and right
                unlock(startTile.yPos - 1, startTile.xPos);
                unlock(endTile.yPos + 1, endTile.xPos);
                for (var i = startTile.yPos; i <= endTile.yPos; i++) {
                    unlock(i, startTile.xPos + 1);
                    unlock(i, endTile.xPos - 1);
                }
            }

            function unlockHWord(startTile, endTile) {
                //unlocks a horizontal word takes two xy coordinate pairs
                //try left and right
                unlock(startTile.yPos, startTile.xPos - 1);
                unlock(endTile.yPos, endTile.xPos + 1);
                for (var i = startTile.xPos; i <= endTile.xPos; i++) {
                    unlock(startTile.yPos + 1, i);
                    unlock(startTile.yPos - 1, i);
                }
            }

            endSelf.addToScore = function (score) {
                gameon.playSound('moved');
                if (score) {
                    gameon.playSound('score');
                }
                if (gameState.players_turn == 1) {
                    gameState.starBar.addMoveScoring(score);
                    if (gameState.starBar.hasFullScore()) {
                        if (!level.time) {
                            gameState.starBar.addMovesBonus(gameState.endHandler.moves);
                        }
                        else {
                            gameState.starBar.addTimeBonus(level.time, gameState.clock.seconds);
                        }
                        gameState.endHandler.gameOver();
                    }
                }
                else {
                    gameState.starBar2.addMoveScoring(score)
                }
            };

            /**
             * if word is in a required word or if a required word is in word
             * @param word
             * @returns {boolean}
             */
            function inRequiredWord(word) {
                var reverseword = word.reverse();
                for (var i = 0; i < gameState.requiredWords.length; i++) {
                    var requiredWord = gameState.requiredWords[i];
                    if (requiredWord.indexOf(word) != -1) {
                        return true;
                    }
                    if (requiredWord.indexOf(reverseword) != -1) {
                        return true;
                    }
                    if (word.indexOf(requiredWord) != -1) {
                        return true;
                    }
                    if (word.indexOf(reverseword) != -1) {
                        return true;
                    }

                }
                return false;
            }

            function isRequiredWord(word) {
                for (var i = 0; i < gameState.requiredWords.length; i++) {
                    if (gameState.requiredWords[i] === word) {
                        return true;
                    }
                }
                return false;
            }

            function removeRequiredWord(word) {
                for (var i = 0; i < gameState.requiredWords.length; i++) {
                    if (gameState.requiredWords[i] === word) {
                        //preserve end then pop off
                        var endPos = gameState.requiredWords.length - 1;
                        gameState.requiredWords[i] = gameState.requiredWords[endPos];
                        gameState.requiredWords.pop();
                        return;
                    }
                }
            }

            var numRequiredWordsFound = 0;

            function updateRequiredWordsView(word) {
                removeRequiredWord(word);
                numRequiredWordsFound++;
                $('#learn-english-words-' + word).addClass('btn-success');
                if (numRequiredWordsFound >= level.required_words.length) {
                    gameState.endHandler.gameOver();
                }
            }

            endSelf.turnEnd = function (endTile) {
                function removeHword(start, end) {
                    for (var k = start; k <= end; k++) {
                        gameState.board.setTile(endTile.yPos, k, new EmptyTile())
                    }
                }

                function removeVword(start, end) {
                    for (var k = start; k <= end; k++) {
                        gameState.board.setTile(k, endTile.xPos, new EmptyTile())
                    }
                }

                //two used for doubling scores
                var matches = 0;
                var scores = 0;

                var removeTheHword = false;

                growTiles();
                //check for good words.

                ////////////////check horizontally then vertically
                var numLeft = 0;
                var numRight = 0;
                var x = endTile.xPos;
                while (x > 0) {
                    x--;
                    if (!gameState.board.getTile(endTile.yPos, x).letter) {
                        break;
                    }
                    numLeft++
                }
                var x = endTile.xPos;
                while (x < level.width - 1) {
                    x++;
                    if (!gameState.board.getTile(endTile.yPos, x).letter) {
                        break;
                    }
                    numRight++
                }
                var startlen = numRight + numLeft + 1;

                //try all lengths down to level.difficulty (2 3 or 4)
                //
                //drag leftStart and rightStart alongto consider all possibilities
                hfinder:
                    while (startlen >= level.min_num_letters_in_a_word) {
                        //try options
                        //go as far left as pos while still including endTile.xPos
                        var leftStart = endTile.xPos;
                        for (var i = 0; i < startlen - 1 && leftStart > 0; i++) {
                            if (!gameState.board.getTile(endTile.yPos, leftStart - 1).letter) {
                                break;
                            }
                            leftStart--
                        }
                        var rightStart = leftStart + startlen - 1;
                        //consider all options from leftStart

                        for (; leftStart <= endTile.xPos && rightStart <= numRight + endTile.xPos; leftStart++, rightStart++) {



                            //take startlen characters starting at leftStart+i
                            var possibleword = "";
                            for (var j = leftStart; j <= rightStart; j++) {
                                possibleword += gameState.board.getTile(endTile.yPos, j).letter
                            }
                            possibleword = possibleword.toLowerCase();
                            var reversepossibleword = possibleword.reverse();
                            var currentWordScores = false;

                            if (words[possibleword]) {

                                var isRequired = isRequiredWord(possibleword);
                                if (isRequired) {
                                    updateRequiredWordsView(possibleword)
                                }
                                if (isRequired || !inRequiredWord(possibleword)) {
                                    currentWordScores = true;
                                    matches = 1;
                                    var currentWordsScore = gameon.wordutils.scoreWord(possibleword);
                                    scores += currentWordsScore;
                                    removeTheHword = true;
                                    showScore(possibleword, currentWordsScore)
                                }
                            }
                            if (!currentWordScores && words[reversepossibleword]) {

                                var isRequired = isRequiredWord(reversepossibleword);
                                if (isRequired) {
                                    updateRequiredWordsView(reversepossibleword)
                                }
                                if (isRequired || !inRequiredWord(reversepossibleword)) {
                                    matches = 1;
                                    var currentWordsScore = gameon.wordutils.scoreWord(possibleword);
                                    scores += currentWordsScore;
                                    removeTheHword = true;
                                    showScore(reversepossibleword, currentWordsScore)
                                }
                            }
                            if (matches >= 1) {
                                unlockHWord(gameState.board.getTile(endTile.yPos, leftStart), gameState.board.getTile(endTile.yPos, rightStart));
                                break hfinder;
                            }
                        }

                        startlen--
                    }
                ////////// Vertical check
                var numTop = 0;
                var numBottom = 0;
                var y = endTile.yPos;
                while (y > 0) {
                    y--;
                    if (!gameState.board.getTile(y, endTile.xPos).letter) {
                        break;
                    }
                    numTop++
                }
                var y = endTile.yPos;
                while (y < level.height - 1) {
                    y++;
                    if (!gameState.board.getTile(y, endTile.xPos).letter) {
                        break;
                    }
                    numBottom++
                }
                var startlen = numBottom + numTop + 1;

                //try all lengths down to 3
                //
                //drag topStart and bottomStart alongto consider all possibilities
                vfinder:
                    while (startlen >= level.min_num_letters_in_a_word) {
                        //try options
                        //go as far left as pos while still including endTile.xPos
                        var topStart = endTile.yPos;
                        for (var i = 0; i < startlen - 1 && topStart > 0; i++) {
                            if (!gameState.board.getTile(topStart - 1, endTile.xPos).letter) {
                                break;
                            }
                            topStart--
                        }
                        var bottomStart = topStart + startlen - 1;
                        //consider all options from topStart

                        for (; topStart <= endTile.yPos && bottomStart <= numBottom + endTile.yPos; topStart++, bottomStart++) {


                            possibleword = "";
                            for (var j = topStart; j <= bottomStart; j++) {
                                possibleword += gameState.board.getTile(j, endTile.xPos).letter
                            }
                            possibleword = possibleword.toLowerCase();
                            var reversepossibleword = possibleword.reverse();
                            var currentWordScores = false;
                            if (words[possibleword]) {

                                var isRequired = isRequiredWord(possibleword);
                                if (isRequired) {
                                    updateRequiredWordsView(possibleword)
                                }
                                if (isRequired || !inRequiredWord(possibleword)) {
                                    currentWordScores = true;
                                    matches++;
                                    var currentWordsScore = gameon.wordutils.scoreWord(possibleword);
                                    scores += currentWordsScore;
                                    removeVword(topStart, bottomStart);
                                    showScore(possibleword, currentWordsScore)
                                }
                            }
                            if (!currentWordScores && words[reversepossibleword]) {

                                var isRequired = isRequiredWord(reversepossibleword);
                                if (isRequired) {
                                    updateRequiredWordsView(reversepossibleword)
                                }
                                if (isRequired || !inRequiredWord(reversepossibleword)) {
                                    matches++;
                                    var currentWordsScore = gameon.wordutils.scoreWord(possibleword);
                                    scores += currentWordsScore;
                                    removeVword(topStart, bottomStart);
                                    showScore(reversepossibleword, currentWordsScore)
                                }
                            }
                            if (matches >= 1) {
                                unlockVWord(gameState.board.getTile(topStart, endTile.xPos), gameState.board.getTile(bottomStart, endTile.xPos));
                                break vfinder;
                            }
                        }

                        startlen--
                    }

                if (removeTheHword) {
                    removeHword(leftStart, rightStart)
                }

                if (matches == 2) {
                    showDouble();
                    scores += scores;
                }
                if (matches == 0) {
                    if (gameState.players_turn == 1) {
                        gameState.comboCounter = 0;
                    }
                    else {
                        gameState.comboCounter2 = 0;
                    }
                }
                else {
                    if (gameState.players_turn == 1) {
                        gameState.comboCounter++;
                        if (gameState.comboCounter >= 2) {
                            scores += getCombo(gameState.comboCounter);
                        }
                    }
                    else {
                        gameState.comboCounter2++;
                        if (gameState.comboCounter2 >= 2) {
                            scores += getCombo(gameState.comboCounter2);
                        }
                    }
                }

                gameState.unselectAll();

                var numspaces = 0;
                for (var i = 0; i < level.height; i++) {
                    for (var j = 0; j < level.width; j++) {

                        if (!gameState.board.getTile(i, j).letter && !gameState.board.getTile(i, j).blocked) {
                            numspaces++
                        }
                    }
                }
                if (numspaces <= 0) {
                    endSelf.gameOver();
                }
                if (numspaces == level.width * level.height && level.growth_rate == 0) {
                    //TODO end the game/skip if someone cant move in two player
                    endSelf.gameOver();
                }
                if (level.moves) {
                    endSelf.setMoves(endSelf.moves - 1);
                }
                endSelf.addToScore(scores);

                //generate random growers
                var growers = [];
                for (var i = 0; i < numspaces - level.growth_rate; i++) {
                    growers.push(new EmptyTile())
                }
                addGrowersTo(growers);

                gameon.shuffle(growers);
                //place them
                var currpos = 0;
                for (var y = 0; y < level.height; y++) {
                    for (var x = 0; x < level.width; x++) {

                        if (!gameState.board.getTile(y, x).letter && !gameState.board.getTile(y, x).blocked) {
                            if (growers[currpos].letter) {
                                gameState.board.setTile(y, x, growers[currpos])
                            }
                            currpos++
                        }
                    }
                }
                var triggerAi = false;
                if (level.is_multiplayer) {
                    if (gameState.players_turn == 1) {
                        gameState.players_turn = 2;
                        if (level.computer_blue_opponent) {
                            triggerAi = true;
                        }
                    }
                    else {
                        gameState.players_turn = 1;
                    }
                }

                gameState.board.render();
                if (triggerAi && !gameState.destroyed) {
                    gameState.aiHandler.makeAiMove();
                }
            };
            endSelf.scoreMove = function (startTile, endTile) {

                // == 1 simulate move on the board

                gameState.board.swapTiles(startTile, endTile);
                var tmp = endTile;
                endTile = startTile;
                startTile = tmp;

                growTiles();


                // == 2 score the move
                var currentMovesScore = 0;
                ///////////////////////////////////
                var matches = 0;
                var scores = 0;
                ////////////////check horizontally then vertically
                var numLeft = 0;
                var numRight = 0;
                var x = endTile.xPos;
                while (x > 0) {
                    x--;
                    if (!gameState.board.getTile(endTile.yPos, x).letter) {
                        break;
                    }
                    numLeft++
                }
                var x = endTile.xPos;
                while (x < level.width - 1) {
                    x++;
                    if (!gameState.board.getTile(endTile.yPos, x).letter) {
                        break;
                    }
                    numRight++
                }
                var startlen = numRight + numLeft + 1;

                //try all lengths down to difficulty (2 3 or 4)
                //
                //drag leftStart and rightStart alongto consider all possibilities
                hfinder:
                    while (startlen >= fixtures.EASY) {
                        //try options
                        //go as far left as pos while still including endTile.xPos
                        var leftStart = endTile.xPos;
                        for (var i = 0; i < startlen - 1 && leftStart - 1 >= 0; i++) {
                            if (!gameState.board.getTile(endTile.yPos, leftStart - 1).letter) {
                                break;
                            }
                            leftStart--;
                        }
                        var rightStart = leftStart + startlen - 1;
                        //consider all options from leftStart

                        for (; leftStart <= endTile.xPos && rightStart <= numRight + endTile.xPos; leftStart++, rightStart++) {



                            //take startlen characters starting at leftStart+i
                            var possibleword = "";
                            for (var j = leftStart; j <= rightStart; j++) {
                                possibleword += gameState.board.getTile(endTile.yPos, j).letter
                            }
                            possibleword = possibleword.toLowerCase();

                            if (words[possibleword]) {
                                //scoreword
                                matches = 1;
                                scores = gameon.wordutils.scoreWord(possibleword);
                                currentMovesScore += scores;
                            }
                            else if (words[possibleword.reverse()]) {
                                //scoreword
                                matches = 1;
                                scores = gameon.wordutils.scoreWord(possibleword);
                                currentMovesScore += scores;
                            }
                            if (matches >= 1) {
                                break hfinder;
                            }
                        }

                        startlen--
                    }
                ////////// Vertical check
                var numTop = 0;
                var numBottom = 0;
                var y = endTile.yPos;
                while (y > 0) {
                    y--;
                    if (!gameState.board.getTile(y, endTile.xPos).letter) {
                        break;
                    }
                    numTop++
                }
                var y = endTile.yPos;
                while (y < level.height - 1) {
                    y++;
                    if (!gameState.board.getTile(y, endTile.xPos).letter) {
                        break;
                    }
                    numBottom++
                }
                var startlen = numBottom + numTop + 1;

                //try all lengths down to 3
                //
                //drag topStart and bottomStart alongto consider all possibilities
                vfinder:
                    while (startlen >= fixtures.EASY) {
                        //try options
                        //go as far left as pos while still including endTile.xPos
                        var topStart = endTile.yPos;
                        for (var i = 0; i < startlen - 1 && topStart - 1 >= 0; i++) {
                            if (!gameState.board.getTile(topStart - 1, endTile.xPos).letter) {
                                break;
                            }
                            topStart--
                        }
                        var bottomStart = topStart + startlen - 1;
                        //consider all options from topStart

                        for (; topStart <= endTile.yPos && bottomStart <= numBottom + endTile.yPos; topStart++, bottomStart++) {


                            possibleword = "";
                            for (var j = topStart; j <= bottomStart; j++) {
                                possibleword += gameState.board.getTile(j, endTile.xPos).letter
                            }
                            possibleword = possibleword.toLowerCase();
                            if (words[possibleword]) {
                                //scoreword
                                matches++;
                                var currentWordsScore = gameon.wordutils.scoreWord(possibleword);
                                scores += currentWordsScore;
                                currentMovesScore += currentWordsScore;
                            }
                            else if (words[possibleword.reverse()]) {
                                //scoreword
                                matches++;
                                var currentWordsScore = gameon.wordutils.scoreWord(possibleword);
                                scores += currentWordsScore;
                                currentMovesScore += currentWordsScore;
                            }
                            if (matches >= 1) {
                                break vfinder;
                            }
                        }

                        startlen--
                    }
                //getdouble
                if (matches == 2) {
                    currentMovesScore += scores;
                }

                ///////////////////////////////////
                // == 3 rollback the board
                gameState.board.swapTiles(startTile, endTile);
                unGrowTiles();

                return currentMovesScore
            };


            endSelf.gameOver = function () {
                if (!gameState.thDone) {
                    gameState.thDone = true;
                    thGame('game_completed', level, {score: gameState.starBar.getScore(), stars: gameState.starBar.numStars, won: !!gameState.starBar.hasWon()});
                }
                if ($.isNumeric(level.id)) {
                    gameon.getUser(function (user) {
                        user.saveScore(level.id, gameState.starBar.getScore());
                        if (gameState.starBar.hasWon()) {
                            if (user.levels_unlocked < level.id) {
                                user.saveLevelsUnlocked(level.id);
                                var numLevels = fixtures.getLevelsByDifficulty(level.difficulty).length;
                                if (user.levels_unlocked % numLevels === 0) {
                                    user.saveDifficultiesUnlocked(user.difficulties_unlocked + 1);
                                }
                            }
                        }
                    });
                }

                gameState.destruct();
                APP.doneLevel(gameState.starBar, gameState.starBar2, level);
            };

            if (!level.moves) {
                gameState.clock = gameon.clock(endSelf.gameOver, level.time_left);
                gameState.clock.start();
            }
            return endSelf;
        };

        gameState.AIHandler = function () {
            var AISelf = {};

            function reverseStr(s) {
                var out = '';
                for (var i = s.length - 1; i >= 0; i--) out += s.charAt(i);
                return out;
            }

            function scoreFlatAt(letters, W, H, ey, ex, minLen) {
                var matches = 0;
                var totalScore = 0;
                var rowBase = ey * W;

                // Horizontal check
                var leftBound = ex;
                while (leftBound > 0 && letters[rowBase + leftBound - 1]) leftBound--;
                var rightBound = ex;
                while (rightBound < W - 1 && letters[rowBase + rightBound + 1]) rightBound++;
                var maxLen = rightBound - leftBound + 1;
                hflat:
                for (var len = maxLen; len >= minLen; len--) {
                    var start = Math.max(leftBound, ex - len + 1);
                    var endMax = Math.min(ex, rightBound - len + 1);
                    for (var s = start; s <= endMax; s++) {
                        var w = '';
                        for (var k = s; k < s + len; k++) w += letters[rowBase + k];
                        if (words[w] || words[reverseStr(w)]) {
                            matches++;
                            totalScore += gameon.wordutils.scoreWord(w);
                            break hflat;
                        }
                    }
                }

                // Vertical check
                var topBound = ey;
                while (topBound > 0 && letters[(topBound - 1) * W + ex]) topBound--;
                var botBound = ey;
                while (botBound < H - 1 && letters[(botBound + 1) * W + ex]) botBound++;
                var maxVLen = botBound - topBound + 1;
                vflat:
                for (var vlen = maxVLen; vlen >= minLen; vlen--) {
                    var vstart = Math.max(topBound, ey - vlen + 1);
                    var vendMax = Math.min(ey, botBound - vlen + 1);
                    for (var vs = vstart; vs <= vendMax; vs++) {
                        var vw = '';
                        for (var vk = vs; vk < vs + vlen; vk++) vw += letters[vk * W + ex];
                        if (words[vw] || words[reverseStr(vw)]) {
                            matches++;
                            totalScore += gameon.wordutils.scoreWord(vw);
                            break vflat;
                        }
                    }
                }

                if (matches === 2) {
                    totalScore += totalScore;
                }
                return totalScore;
            }

            AISelf.makeAiMove = function () {
                if (gameState.destroyed) {
                    return;
                }

                function computeAndMove() {
                    gameState._aiRaf = 0;
                    if (gameState.destroyed) {
                        return;
                    }

                    var W = level.width;
                    var H = level.height;
                    var N = W * H;
                    var minLen = fixtures.EASY;
                    var letters = new Array(N);
                    var passable = new Uint8Array(N);
                    var blueIndices = [];

                    for (var y = 0; y < H; y++) {
                        var rb = y * W;
                        for (var x = 0; x < W; x++) {
                            var idx = rb + x;
                            var t = gameState.board.getTile(y, x);
                            letters[idx] = t && t.letter ? t.letter.toLowerCase() : '';
                            passable[idx] = t && t.canPassThrough ? 1 : 0;
                            if (t && t.isRed === false && t.letter && !t.halfgrown) {
                                blueIndices.push(idx);
                            }
                        }
                    }

                    var visited = new Int32Array(N);
                    var queue = new Int32Array(N);
                    var visitStamp = 0;
                    var bestSrc = -1;
                    var bestDst = -1;
                    var maxScore = -1;
                    var totalNumMovesFound = 0;

                    for (var i = 0; i < blueIndices.length; i++) {
                        var srcIdx = blueIndices[i];
                        visitStamp++;
                        var qHead = 0, qTail = 0;
                        visited[srcIdx] = visitStamp;
                        queue[qTail++] = srcIdx;
                        var srcLetter = letters[srcIdx];

                        while (qHead < qTail) {
                            var cur = queue[qHead++];
                            var cy = (cur / W) | 0;
                            var cx = cur - cy * W;

                            // 4-neighbor BFS
                            var nIdx;
                            if (cy > 0) {
                                nIdx = cur - W;
                                if (passable[nIdx] && visited[nIdx] !== visitStamp) {
                                    visited[nIdx] = visitStamp;
                                    queue[qTail++] = nIdx;
                                }
                            }
                            if (cy < H - 1) {
                                nIdx = cur + W;
                                if (passable[nIdx] && visited[nIdx] !== visitStamp) {
                                    visited[nIdx] = visitStamp;
                                    queue[qTail++] = nIdx;
                                }
                            }
                            if (cx > 0) {
                                nIdx = cur - 1;
                                if (passable[nIdx] && visited[nIdx] !== visitStamp) {
                                    visited[nIdx] = visitStamp;
                                    queue[qTail++] = nIdx;
                                }
                            }
                            if (cx < W - 1) {
                                nIdx = cur + 1;
                                if (passable[nIdx] && visited[nIdx] !== visitStamp) {
                                    visited[nIdx] = visitStamp;
                                    queue[qTail++] = nIdx;
                                }
                            }
                        }

                        // queue[1..qTail-1] are all reachable target squares
                        for (var j = 1; j < qTail; j++) {
                            var dstIdx = queue[j];
                            totalNumMovesFound++;
                            var dstLetter = letters[dstIdx];
                            letters[dstIdx] = srcLetter;
                            letters[srcIdx] = dstLetter;

                            var dy = (dstIdx / W) | 0;
                            var dx = dstIdx - dy * W;
                            var sc = scoreFlatAt(letters, W, H, dy, dx, minLen);

                            letters[srcIdx] = srcLetter;
                            letters[dstIdx] = dstLetter;

                            if (sc >= maxScore) {
                                maxScore = sc;
                                bestSrc = srcIdx;
                                bestDst = dstIdx;
                            }
                        }
                    }

                    if (totalNumMovesFound === 0 || bestSrc === -1) {
                        gameState.endHandler.gameOver();
                        return;
                    }

                    var srcTile = gameState.board.getTile((bestSrc / W) | 0, bestSrc % W);
                    var dstTile = gameState.board.getTile((bestDst / W) | 0, bestDst % W);

                    srcTile.click();
                    gameState._aiTimer = setTimeout(function () {
                        gameState._aiTimer = null;
                        if (gameState.destroyed) {
                            return;
                        }
                        dstTile.click();
                    }, gameon.noAnimation ? 0 : 180);
                }

                if (!gameon.noAnimation && typeof requestAnimationFrame === 'function') {
                    gameState._aiRaf = requestAnimationFrame(computeAndMove);
                } else {
                    computeAndMove();
                }
            };


            return AISelf;
        };

        gameState.render = function (target) {
            gameState.$target = $(target);
            gameState.$target.html(gameState.$html);
        };

        construct();
        return gameState;
    };

    return self;
})();
