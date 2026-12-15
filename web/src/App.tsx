
import './App.css'

function App() {
  return (
    <main className="miami-files">
      <header className="site-header">
        <div className="brand">
          <h1>MiamiFiles</h1>
          <p>Discover. Connect. Share.</p>
        </div>
        <button className="login-button">Log in</button>
      </header>

      <section className="hero">
        <div className="hero-content">
          <h2>Welcome to MiamiFiles</h2>
          <p>Discover the people, places, ideas, and stories of Miami.</p>
          <button className="explore-button">Explore</button>
        </div>
      </section>

      <section className="content-area">
        <div className="featured-column">
          <h2>Featured</h2>

          <article className="content-card">
            <div className="card-image" />
            <div className="card-body">
              <span className="category">COMMUNITY</span>
              <h3>Discover Miami</h3>
              <p>
                A place to explore local stories, resources,
                projects, and the people making things happen.
              </p>
              <a href="#">Explore more →</a>
            </div>
          </article>
        </div>

        <div className="main-column">
          <h2>Explore MiamiFiles</h2>
          <p>
            A growing collection of content and resources
            for our community.
          </p>
        </div>
      </section>

      <footer>
        <p>MiamiFiles · Discover something new.</p>
      </footer>
    </main>
  )
}

export default App
