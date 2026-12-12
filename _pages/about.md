---
description: "Zilang Chen, an M.S.E. student at the University of Pennsylvania, working across tactile sensing, deep learning, and robotic systems."
layout: research
permalink: /
title: "Zilang Chen"
author_profile: false
excerpt: "Robotics, tactile sensing, and machine learning. M.S.E. student at the University of Pennsylvania."
---
{% assign grasp = site.data.project_sites | where: "key", "grasp" | first %}
<div class="profile-home">
  <header class="overview-intro">
    <h1 class="overview-name">Zilang Chen</h1>
    <p class="overview-bio">I’m a master’s student at Penn and a research intern in <a href="https://lingjie0206.github.io/">Prof. Lingjie Liu</a>’s Penn Computer Graphics Lab.</p>
    <section class="overview-interests" aria-labelledby="interests-title">
      <h2 id="interests-title">Research Interests</h2>
      <ul>
        <li>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10.5a8.5 8.5 0 1 1 17 0v2M4 14c0 1-.3 2-.8 2.9M6.5 19c1.1-2.1 1-5.7 1-8.5a4.5 4.5 0 0 1 9 0c0 3.2.9 5.3 2.9 7M10 21c1.8-3.1 2-6.9 2-10.5M14.8 16.9a11 11 0 0 0 2.1 3.3"/></svg>
          <a href="{% link _pages/grasp-status.html %}">{{ grasp.title | escape }}</a>
        </li>
        <li>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.8-5.9L21 9m0-5v5h-5M21 12a9 9 0 0 1-15.8 5.9L3 15m0 5v-5h5"/><path d="m9 12 2 2 4-4"/></svg>
          <span>Reinforcement Learning for Adaptive Robot Skills</span>
        </li>
      </ul>
    </section>
    <a class="overview-arm" href="#stratapose" aria-label="Watch the StrataPose hardware demo" title="Two Franka Pandas in animation · See the StrataPose hardware demo">
      {% include panda-loop.html scene="stack" width=864 height=456 %}
    </a>
  </header>

  <div class="overview-projects">
    <section class="overview-selected" aria-labelledby="selected-title">
      <div class="overview-heading">
        <h2 id="selected-title">Selected Research</h2>
        <a href="{{ '/portfolio/' | relative_url }}">All projects <span aria-hidden="true">→</span></a>
      </div>
      <article class="research-feature project-title-card" id="grasp-tactile">
        <h3>{% include grasp-title-link.html project=grasp %}</h3>
      </article>
      {% assign reconstruction = site.portfolio | where: "url", "/portfolio/deformation-reconstruction" | first %}
      <article class="research-feature" id="deformation-research">
        <p class="overview-venue project-context">{% include project-marks.html project="deformation-reconstruction" %}IROS 2026 · Second author</p>
        <h3><a href="{{ reconstruction.url | relative_url }}">{{ reconstruction.title | escape }}</a></h3>
        <figure class="overview-demo">
          <video controls muted playsinline preload="none" poster="{{ '/images/portfolio/deformation-reconstruction/web/reconstruction-poster.webp' | relative_url }}" width="1440" height="480" aria-label="Synchronized physical and reconstructed soft-robot motion" aria-describedby="home-demo-caption" loop data-autoplay>
            <source src="{{ '/images/portfolio/deformation-reconstruction/web/reconstruction-demo.mp4' | relative_url }}" type="video/mp4">
            <a href="{{ '/images/portfolio/deformation-reconstruction/web/reconstruction-demo.mp4' | relative_url }}">Watch the reconstruction demo</a>.
          </video>
          <figcaption id="home-demo-caption"><span>Physical specimen</span><span>3D model · front</span><span>3D model · back</span></figcaption>
        </figure>
        <p>The model needs only tactile readings and sequence position at inference.</p>
        <details class="overview-role">
          <summary>My contribution</summary>
          <p>I wrote the sensor acquisition software, collected data and preprocessed the geometry. I used the sensor data to train and evaluate soft-robot reconstruction models.</p>
        </details>
        <div class="overview-actions">
          <a href="{{ reconstruction.url | relative_url }}">Explore project <span aria-hidden="true">→</span></a>
          <a href="https://doi.org/10.1109/IROS61738.2026.11776700">Paper <span aria-hidden="true">↗</span></a>
          <a href="https://arxiv.org/abs/2603.19543">arXiv <span aria-hidden="true">↗</span></a>
          <button type="button" hidden data-film-toggle="deformation-research" aria-label="Pause reconstruction"><i class="fa-solid fa-pause" aria-hidden="true"></i></button>
        </div>
        {% include iom-links.html %}
      </article>
    </section>

    <section class="overview-systems" aria-labelledby="engineering-title">
      <div class="overview-films">
        <div class="overview-heading"><h2 id="engineering-title">Robotic Systems</h2></div>
        {% assign film_keys = "affordarium,stratapose" | split: "," %}
        {% for key in film_keys %}
          {% assign system = site.data.project_sites | where: "key", key | first %}
          {% assign caption_id = "home-" | append: key | append: "-caption" %}
          <article id="{{ key }}" aria-labelledby="{{ key }}-title">
            {% include project-film.html project=system caption_id=caption_id compact=true %}
            <div class="overview-film-body">
              <div class="overview-film-title">
                <h3 id="{{ key }}-title">{% include project-marks.html project=key %}<a href="{{ system.external_url }}">{{ system.title }} <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a></h3>
                <button type="button" hidden data-film-toggle="{{ key }}" aria-label="Pause {{ system.title }}"><i class="fa-solid fa-pause" aria-hidden="true"></i></button>
              </div>
              <p class="system-summary">{{ system.home_summary | escape }}</p>
              <details class="film-notes">
                {% capture notes_label %}{{ system.title }} · {% if system.index_role %}My role and video credits{% else %}Video credits{% endif %}{% endcapture %}
                <summary aria-label="{{ notes_label }}" title="{{ notes_label }}"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></summary>
                {% if system.index_role %}<p>{{ system.index_role }}</p>{% endif %}
                {% if key == "stratapose" %}
                  <div class="stratapose-measure">
                    <div><span class="stratapose-delay">23.93 <small>s</small></span><span class="stratapose-measure-label">Open request to finger motion</span></div>
                    <img src="{{ '/images/home/stratapose-finger-spacing.png' | relative_url }}" width="128" height="48" alt="Finger spacing stayed level, then rose sharply." loading="lazy" decoding="async">
                  </div>
                {% endif %}
                <p>{% include film-credit.html project=system %}</p>
              </details>
            </div>
          </article>
        {% endfor %}
      </div>
      <div class="engineering-grid">
        <article id="climbing-exoskeleton" class="engineering-card">
          {% include project-film.html src="/images/home/exoskeleton-rig.mp4" poster="/images/home/exoskeleton-rig.webp" caption="Hand exoskeleton gripping the bars of the test rig." caption_id="home-exo-caption" compact=true %}
          <div class="engineering-copy"><h3 id="exo-card-title">{% include project-marks.html project="climbing-hand-exo" %}<a href="{{ '/portfolio/climbing-hand-exo' | relative_url }}">Climbing-Assisted Hand Exoskeleton <span aria-hidden="true">↗</span></a></h3><p>Motors help close the fingers, and a ratchet holds the grip.</p></div>
        </article>
        <article id="ball-collecting" class="engineering-card">
          {% include project-film.html src="/images/home/ball-collection.mp4" poster="/images/home/ball-collection.webp" caption="The collector approaches a ball on the competition floor." caption_id="home-ball-caption" compact=true %}
          <div class="engineering-copy"><h3 id="ball-card-title">{% include project-marks.html project="ball-picking-robot" %}<a href="{{ '/portfolio/ball-picking-robot' | relative_url }}">Ball-Collecting Robot <span aria-hidden="true">↗</span></a></h3><p>Forward motion guides balls of different sizes into a hopper.</p></div>
        </article>
        <article>
          <a class="engineering-card" href="{{ '/portfolio/angkor-bloom' | relative_url }}" aria-labelledby="robocon-card-title">
            <div class="engineering-visual"><img src="{{ '/images/home/robocon.webp' | relative_url }}" alt="Two SCUT competition robots with their front mechanisms facing the camera." width="640" height="480" loading="lazy" decoding="async"></div>
            <div class="engineering-copy"><h3 id="robocon-card-title">{% include project-marks.html project="angkor-bloom" %}ROBOCON 2023 <span aria-hidden="true">↗</span></h3><p>Two robots from SCUT’s RobotIC Lab collect rings and toss them onto poles.</p></div>
          </a>
        </article>
      </div>
    </section>
  </div>

  {% assign recent_outputs = site.publications | sort: "date" | reverse %}
  <section class="research-section" aria-labelledby="publications-title">
    <div class="research-section-heading"><h2 id="publications-title">Recent Publications</h2><a href="{{ '/publications/' | relative_url }}">View all publications <span aria-hidden="true">↗</span></a></div>
    <div class="profile-publications">
      {% for publication in recent_outputs limit: 2 %}
      <article class="profile-publication">
        <span class="publication-year">{{ publication.date | date: '%Y' }}</span>
        <div><h3><a href="{{ publication.url | relative_url }}">{{ publication.title }}</a></h3>
          <p>{% if publication.status == 'accepted' %}Accepted to <em>{{ publication.venue }}</em>.{% else %}Published in <em>{{ publication.venue }}</em>{% if publication.venue_note %} · {{ publication.venue_note }}{% endif %}.{% endif %}</p>
        </div>
        {% if publication.paperurl %}<a class="publication-paper" href="{{ publication.paperurl }}">Paper <span aria-hidden="true">↗</span></a>{% endif %}
      </article>
      {% endfor %}
    </div>
  </section>
  {% include photography-teaser.html %}
</div>
