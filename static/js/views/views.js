(function () {
    "use strict";
    window.APP = window.APP || {Routers: {}, Collections: {}, Models: {}, Views: {}};

    APP.Views['/'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('templates/shared/start.jinja2'));
            this.$el.find('.ws-daily-meta').text(wsDaily.metaText());

            return this;
        }
    });

    APP.Views['/campaign'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            var $html = $(evutils.render('templates/shared/campaign.jinja2'));
            this.$el.html($html);

            gameon.getUser(function (user) {
                var difficultiesUnlocked = user.difficulties_unlocked;
                if (difficultiesUnlocked >= 1) {
                    gameon.unlock($html.find('.mm-difficulty--' + fixtures.MEDIUM));
                }
                if (difficultiesUnlocked >= 2) {
                    gameon.unlock($html.find('.mm-difficulty--' + fixtures.HARD));
                }
                if (difficultiesUnlocked >= 3) {
                    gameon.unlock($html.find('.mm-difficulty--' + fixtures.EXPERT));
                }
            });

            return this;
        }
    });
    APP.Views['/campaign/:difficulty'] = Backbone.View.extend({
        initialize: function (options) {
            this.difficulty = options.args[0];
        },

        render: function () {
            var levelsSelf = this;

            var LevelLink = function (id, locked) {
                var self = this;

                self.locked = locked;
                self.id = id;
                self.stars = {
                    render: function () {
                        return '';
                    }
                };

                self.click = function () {
                    var levelIdx = fixtures.getLevelIdx(self.id);
                    if (!levelIdx) {
                        levelIdx = 1;
                    }
                    APP.goto('/campaign/' + levelsSelf.difficulty + '/' + levelIdx);
                };

                self.render = function () {
                    if (self.locked) {
                        return '<button type="button" class="btn btn-danger btn-lg" disabled="disabled"><span class="glyphicon glyphicon-lock"></span></button>';
                    }
                    var output = ['<button type="button" class="btn btn-danger btn-lg">' + self.id];
                    if (typeof self.stars !== 'undefined') {
                        output.push(' ' + self.stars.render());
                    }
                    output.push('</button>');
                    return output.join('');
                }
            };
            var levels = fixtures.getLevelsByDifficulty(levelsSelf.difficulty);
            levelsSelf.levelsList = levels;
            gameon.getUser(function (user) {
                var tiles = [];
                var highScores = user.getHighScores();

                for (var i = 0; i < levels.length; i++) {
                    var locked = true;
                    if (user.levels_unlocked + 1 >= levels[i].id) {
                        locked = false;
                    }

                    var tile = new LevelLink(levels[i].id, locked);
                    if (i < highScores.length) {
                        tile.stars = new gameon.Stars(levels[i].star_rating, highScores[i].score);
                    }
                    tiles.push(tile);
                }
                levelsSelf.board = new gameon.Board(4, 4, tiles);
                levelsSelf.$el.html(evutils.render('templates/shared/levels.jinja2'));
                levelsSelf.board.render(levelsSelf.$el.find('.mm-levels'));
                levelsSelf.renderCallback();
            });

            return levelsSelf;
        },
        rendersAsync: true,
        renderCallback: $.noop
    });

    APP.Views['/campaign/:difficulty/:level'] = Backbone.View.extend({
        initialize: function (options) {
            this.difficulty = options.args[0];
            this.levelIdx = +options.args[1] - 1;
        },

        render: function () {

            var self = this;

            var level = fixtures.getLevelsByDifficulty(self.difficulty)[self.levelIdx];

            APP.game = new wordsmashing.Game(level);
            APP.game.render(self.$el);

            return self;
        }
    });

    APP.Views['/daily'] = Backbone.View.extend({
        render: function () {
            APP.game = new wordsmashing.Game(wsDaily.level());
            APP.game.render(this.$el);
            return this;
        }
    });

    APP.Views['/done-level'] = Backbone.View.extend({
        initialize: function (options) {
            this.starBar = options.args[0];
            this.starBar2 = options.args[1];
            this.level = options.args[2];
        },

        // Big star row (earned stars pop in one by one) + score count-up.
        renderResultHeader: function ($html) {
            var stars = this.starBar.numStars, score = this.starBar.getScore();
            var out = ['<div class="ws-result" role="status"><div class="ws-result__stars" aria-label="' + stars + ' of 3 stars">'];
            for (var i = 1; i <= 3; i++) {
                out.push('<span class="ws-result__star' + (i <= stars ? ' is-on' : '') + '" style="animation-delay:' + (150 + i * 230) + 'ms">&#9733;</span>');
            }
            out.push('</div><div class="ws-result__score">' + score + '</div><div class="ws-result__label">points</div></div>');
            var $res = $(out.join(''));
            $html.find('.mm-starbar').first().hide().before($res);
            var $num = $res.find('.ws-result__score');
            if (!window.requestAnimationFrame || score <= 0) return;
            var t0 = 0, dur = 800;
            $num.text('0');
            function step(t) {
                if (!t0) t0 = t;
                var k = Math.min(1, (t - t0) / dur);
                $num.text(Math.round(score * (1 - Math.pow(1 - k, 3))));
                if (k < 1) requestAnimationFrame(step);
            }
            requestAnimationFrame(step);
        },

        render: function () {

            var self = this;

            var $html = $(evutils.render('templates/shared/done-level.jinja2'));
            self.$el.html($html);


            self.starBar.render($html.find('.mm-starbar'));
            if (self.starBar2) {
                self.starBar2.render($html.find('.mm-starbar2'));
            }
            $html.find('.gameon-starbar__center-message').hide();
            if (self.level && self.level.daily) {
                return self.renderDaily($html);
            }
            var shareText = self.level && self.level.is_multiplayer ?
                'I just played a Word Smashing versus match. Think you can beat me?' :
                'I scored ' + self.starBar.getScore() + ' points on Word Smashing' +
                (self.level && self.level.difficulty ? ' (' + fixtures.difficultyIdToName(self.level.difficulty) + ' level ' + fixtures.getLevelIdx(self.level) + ')' : '') +
                '. Can you beat me?';
            $html.find('[data-share]').attr('data-share-text', shareText);

            $html.addClass('ws-done');
            if (!self.level.is_multiplayer) {
                self.renderResultHeader($html);
            }
            var $button = $html.find('#mm-next-level');
            if (self.starBar.hasWon()) {
                $button.addClass('ws-next-primary');
                $button.removeClass('disabled');
                $button.find('.fa-lock').remove();
                $button.click(function () {
                    self.nextLevel(self.level);
                });
            }
            if (self.isLastLevel(self.level)) {
                $button.hide();
            }
            $html.find('#mm-replay').click(function () {
                APP.gotoLevelSilently(self.level);
            });
            var endMessage = $html.find('.mm-end-message p');
            if (self.level.is_multiplayer) {
                if (self.level.computer_blue_opponent) {
                    if (self.starBar.getScore() > self.starBar2.getScore()) {
                        endMessage.html('You Win!!!!');
                        gameon.loopSound('win');
                    }
                    else if (self.starBar.getScore() == self.starBar2.getScore()) {
                        endMessage.html('Tie!');
                    }
                    else {
                        endMessage.html('Blue Wins. Play Again!');
                    }
                }
                else {
                    if (self.starBar.getScore() > self.starBar2.getScore()) {
                        endMessage.html('Red Wins!');
                    }
                    else if (self.starBar.getScore() == self.starBar2.getScore()) {
                        endMessage.html('Tie!');
                    }
                    else {
                        endMessage.html('Blue Wins!');
                    }
                }

            }
            else if (self.starBar.numStars == 0) {
                endMessage.html('Play Again!');
            }
            else if (self.starBar.numStars == 1) {
                endMessage.html('Good!');
            }
            else if (self.starBar.numStars == 2) {
                endMessage.html('Great!');
            }
            endMessage.fadeIn();
            if (self.starBar.movesBonus && self.starBar.movesBonus.bonus) {
                $html.find('.mm-bonus-message').append(
                        'Moves Bonus: ' + self.starBar.movesBonus.bonus +
                        ' Points!'
                );
            }
            else if (self.starBar.timeBonus && self.starBar.timeBonus.bonus) {
                $html.find('.mm-bonus-message').append(
                        'Time Bonus: ' + self.starBar.timeBonus.bonus +
                        ' Points!'
                );
            }
            if (self.starBar.hasWon() && self.isLastLevel(self.level)) {
                endMessage.append(' <br /> Congratulations You have Won The Game!!!');
            }
            if (self.starBar.hasWon()) {
                gameon.loopSound('win');
            }
            $('.mm-responsivead-bottom').show();

            return self;
        },
        renderDaily: function ($html) {
            var r = wsDaily.record(this.starBar.getScore(), this.starBar.numStars);
            wsDaily.renderResult($html.find('.ws-daily-result'), r);
            $html.find('[data-share]').attr('data-share-text', wsDaily.shareText(r)).attr('data-share-url', location.origin + '/daily').text('Share daily score');
            $html.find('#mm-next-level').parent().hide();
            $html.find('#mm-replay').parent().removeClass('left').addClass('text-center');
            $html.find('#mm-replay').text('Retry daily').click(function () {
                APP.router.daily();
            });
            $html.find('.mm-end-message p').text(r.isBest && r.tries > 1 ? 'New best today!' : this.starBar.numStars >= 1 ? 'Nice smashing!' : 'Daily done!').fadeIn();
            gameon.loopSound(this.starBar.numStars >= 1 ? 'win' : 'score');
            $('.mm-responsivead-bottom').show();
            return this;
        },
        isLastLevel: function (lvl) {
            return lvl.id === fixtures.LEVELS[fixtures.LEVELS.length - 1].id;
        },
        nextLevel: function (level) {
            var nextLevel = fixtures.LEVELS[level.id];
            APP.gotoLevel(nextLevel);
        }

    });

    APP.Views['/versus'] = Backbone.View.extend({
        initialize: function (options) {

        },

        render: function () {
            this.$el.html(evutils.render('templates/shared/versus.jinja2'));

            return this;
        }
    });


    APP.Views['/versus/1player'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            var self = this;

            var level = {
                "blocked_spaces": [],
                "growth_rate": 4,
                "id": null,
                "moves": 999,
                "time_left": null,
                "num_start_letters": 14,
                "difficulty": 3,
                "locked_spaces": [],
                "height": 9,
                "width": 9,
                "star_rating": [900],
                "is_multiplayer": true,
                "min_num_letters_in_a_word": 3,
                "computer_blue_opponent": true
            };

            APP.game = new wordsmashing.Game(level);
            APP.game.render(self.$el);

            return self;
        }
    });

    APP.Views['/versus/2player'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            var self = this;

            var level = {
                "blocked_spaces": [],
                "growth_rate": 4,
                "id": null,
                "moves": 999,
                "time_left": null,
                "num_start_letters": 14,
                "difficulty": 3,
                "locked_spaces": [],
                "height": 9,
                "width": 9,
                "star_rating": [900],
                "is_multiplayer": true,
                "min_num_letters_in_a_word": 3,
                "computer_blue_opponent": false
            };

            APP.game = new wordsmashing.Game(level);
            APP.game.render(self.$el);

            return self;
        }
    });

    APP.Views['/contact'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('templates/shared/contact.jinja2'));
            return this;
        }
    });
    APP.Views['/learn-english'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('templates/shared/learn-english.jinja2', {LEARN_ENGLISH_LEVELS: fixtures.LEARN_ENGLISH_LEVELS}));
            return this;
        }
    });
    APP.Views['/learn-english/:levelkey'] = Backbone.View.extend({
        initialize: function (options) {
            this.levelkey = options.args[0];
        },

        render: function () {
            var self = this;
            self.$el.html(evutils.render('templates/shared/learn-english-level.jinja2', {level: fixtures.LEARN_ENGLISH_LEVELS[self.levelkey]}));

            var level = {
                "blocked_spaces": [],
                "growth_rate": 2,
                "id": null,
                "moves": 999,
                "time_left": null,
                "num_start_letters": 14,
                "difficulty": 3,
                "locked_spaces": [],
                "height": 9,
                "width": 9,
                "star_rating": [999],
                "is_multiplayer": false,
                "min_num_letters_in_a_word": 3,
                "computer_blue_opponent": false
            };
            var learn_english_level = $.extend(fixtures.LEARN_ENGLISH_LEVELS[self.levelkey], level);

            APP.game = new wordsmashing.Game(learn_english_level);
            APP.game.render(self.$el.find('.learn-english-level_game'));

            return self;
        }
    });

    APP.Views['/about'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('static/templates/shared/about.jinja2'));
            return this;
        }
    });
    APP.Views['/terms'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('static/templates/shared/terms.jinja2'));
            return this;
        }
    });
    APP.Views['/privacy'] = Backbone.View.extend({
        initialize: function (options) {
        },

        render: function () {
            this.$el.html(evutils.render('static/templates/shared/privacy.jinja2'));
            return this;
        }
    });


    APP.Views.Header = Backbone.View.extend({
        initialize: function (options) {
            this.path = options.path;
        },

        render: function () {
            var self = this;
            gameon.getUser(function (user) {
                self.$el.html(evutils.render('templates/shared/header.jinja2', {'path': self.path, 'user': user}));
            });

            return self;
        }
    });

    APP.Views.Footer = Backbone.View.extend({
        initialize: function (options) {
            this.path = options.path;
        },

        render: function () {
            this.$el.html(evutils.render('templates/shared/footer.jinja2', {'path': this.path}));
            return this;
        }
    });

}());
