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
    <div class="overview-identity">
      <p>Robotics <span>·</span> Sensing <span>·</span> Learning</p>
      <h1>Zilang Chen</h1>
    </div>
    <p class="overview-bio">At {{ grasp.affiliation | escape }}, I work on <a href="{% link _pages/grasp-status.html %}">{{ grasp.title | downcase | escape }}</a>.</p>
    <a class="overview-arm" href="#stratapose" aria-label="See the StrataPose pick-and-place demo" title="Two-arm animation · View the StrataPose hardware demo">
      <canvas id="pick-place" width="960" height="448" aria-hidden="true"></canvas>
    </a>
  </header>
  <div class="overview-interests">
    <strong id="interests-title">Research Interests</strong>
    <span>Tactile Manipulation</span>
    <span>Reinforcement Learning for Adaptive Robot Skills</span>
  </div>

  <div class="overview-projects">
    <section class="overview-selected" aria-labelledby="selected-title">
      <div class="overview-heading">
        <h2 id="selected-title">Selected Research</h2>
        <a href="{{ '/portfolio/' | relative_url }}">All projects <span aria-hidden="true">→</span></a>
      </div>
      <article class="research-feature project-title-card" id="grasp-tactile">
        <h3>{% include grasp-title-link.html project=grasp %}</h3>
      </article>
      <article class="research-feature" id="deformation-research">
        <p class="overview-venue project-context">{% include project-marks.html project="deformation-reconstruction" %}IROS 2026 · Published · Second author</p>
        <h3><a href="{{ '/portfolio/deformation-reconstruction' | relative_url }}" title="Zero-Shot Deformation Reconstruction for Soft Robots">Reconstructing a soft robot’s shape</a></h3>
        <figure class="overview-demo">
          <video controls muted playsinline preload="none" poster="{{ '/images/portfolio/deformation-reconstruction/web/reconstruction-poster.webp' | relative_url }}" width="1440" height="480" aria-label="Synchronized physical and reconstructed soft-robot motion" aria-describedby="home-demo-caption" loop data-autoplay>
            <source src="{{ '/images/portfolio/deformation-reconstruction/web/reconstruction-demo.mp4' | relative_url }}" type="video/mp4">
            <a href="{{ '/images/portfolio/deformation-reconstruction/web/reconstruction-demo.mp4' | relative_url }}">Watch the reconstruction demo</a>.
          </video>
          <figcaption id="home-demo-caption"><span>Physical specimen</span><span>3D model · front</span><span>3D model · back</span></figcaption>
        </figure>
        <p>The model reconstructs 3D shape from tactile readings and sequence position, without a camera at inference.</p>
        <details class="overview-role">
          <summary><strong>My work.</strong> Sensor acquisition software, data collection and model training</summary>
          <p>I preprocessed the geometry and used the sensor data to train and evaluate soft-robot reconstruction models.</p>
        </details>
        <div class="overview-actions">
          <a href="{{ '/portfolio/deformation-reconstruction' | relative_url }}">Explore project <span aria-hidden="true">→</span></a>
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
            {% include project-film.html project=system caption_id=caption_id %}
            <div class="overview-film-title">
              <h3 id="{{ key }}-title">{% include project-marks.html project=key %}<a href="{{ system.external_url }}">{{ system.title }} <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a></h3>
              <button type="button" hidden data-film-toggle="{{ key }}" aria-label="Pause {{ system.title }}"><i class="fa-solid fa-pause" aria-hidden="true"></i></button>
            </div>
            {% if system.index_role %}
              <details class="overview-role">
                <summary>My role</summary>
                <p>{{ system.index_role }}</p>
                {% if key == "stratapose" %}
                  <div class="stratapose-measure">
                    <div><span class="stratapose-delay">23.93 <small>s</small></span><span class="stratapose-measure-label">Open request to finger motion</span></div>
                    <img src="{{ '/images/home/stratapose-finger-spacing.png' | relative_url }}" width="128" height="48" alt="Finger spacing stayed level, then rose sharply." loading="lazy" decoding="async">
                  </div>
                {% endif %}
              </details>
            {% endif %}
          </article>
        {% endfor %}
      </div>
      <div class="engineering-grid">
        <article id="climbing-exoskeleton" class="engineering-card">
          {% include project-film.html src="/images/home/exoskeleton-rig.mp4" poster="/images/home/exoskeleton-rig.webp" caption="Hand exoskeleton gripping the bars of the test rig." caption_id="home-exo-caption" %}
          <div class="engineering-copy"><h3 id="exo-card-title">{% include project-marks.html project="climbing-hand-exo" %}<a href="{{ '/portfolio/climbing-hand-exo' | relative_url }}">Climbing-Assisted Hand Exoskeleton <span aria-hidden="true">↗</span></a></h3><p>I programmed the grip controller and helped build a glove with 14 pressure sensors.</p></div>
        </article>
        <article id="ball-collecting" class="engineering-card">
          {% include project-film.html src="/images/home/ball-collection.mp4" poster="/images/home/ball-collection.webp" caption="The collector approaches a ball on the competition floor." caption_id="home-ball-caption" %}
          <div class="engineering-copy"><h3 id="ball-card-title">{% include project-marks.html project="ball-picking-robot" %}<a href="{{ '/portfolio/ball-picking-robot' | relative_url }}">Ball-Collecting Robot <span aria-hidden="true">↗</span></a></h3><p>I led the team and drove the robot to second place in our course competition.</p></div>
        </article>
        <article>
          <a class="engineering-card" href="{{ '/portfolio/angkor-bloom' | relative_url }}" aria-labelledby="robocon-card-title">
            <div class="engineering-visual"><img src="{{ '/images/home/robocon.webp' | relative_url }}" alt="Two SCUT competition robots with their front mechanisms facing the camera." width="640" height="480" loading="lazy" decoding="async"></div>
            <div class="engineering-copy"><h3 id="robocon-card-title">{% include project-marks.html project="angkor-bloom" %}ROBOCON 2023 <span aria-hidden="true">↗</span></h3><p>I helped build the ring pickup mechanism for SCUT’s National Third Prize team.</p></div>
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
